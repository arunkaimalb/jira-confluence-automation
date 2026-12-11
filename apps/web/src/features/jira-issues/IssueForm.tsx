import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { issueCreateSchema } from '@jca/shared';
import { ApiError } from '../../api/client.js';
import { createIssue } from './api.js';
import styles from './IssueForm.module.css';

interface FormValues {
  projectKey: string;
  issueType: string;
  summary: string;
  description: string;
  labels: string;
  priority: string;
  assigneeAccountId: string;
  parentKey: string;
}

const EMPTY: FormValues = {
  projectKey: '',
  issueType: 'Task',
  summary: '',
  description: '',
  labels: '',
  priority: '',
  assigneeAccountId: '',
  parentKey: '',
};

type FieldErrors = Partial<Record<keyof FormValues, string>>;

const optional = (value: string) => (value.trim() === '' ? undefined : value.trim());

function toRequestBody(values: FormValues) {
  return {
    projectKey: values.projectKey.trim(),
    issueType: values.issueType.trim(),
    summary: values.summary,
    description: values.description.trim() === '' ? undefined : values.description,
    labels: values.labels.split(/[\s,]+/).filter(Boolean),
    priority: optional(values.priority),
    assigneeAccountId: optional(values.assigneeAccountId),
    parentKey: optional(values.parentKey),
  };
}

// Field errors from the shared schema or the server are keyed by the first path segment.
function collectFieldErrors(fields: { path: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const { path, message } of fields) {
    const name = path.split('.')[0] as keyof FormValues;
    if (name in EMPTY && !errors[name]) errors[name] = message;
  }
  return errors;
}

function serverFieldErrors(error: ApiError): FieldErrors {
  const fields = error.details['fields'];
  return error.code === 'VALIDATION_ERROR' && Array.isArray(fields)
    ? collectFieldErrors(fields as { path: string; message: string }[])
    : {};
}

function upstreamMessages(error: ApiError): string[] {
  const upstream = error.details['upstream'] as
    { errorMessages?: string[]; errors?: Record<string, string> } | undefined;
  return [
    ...(upstream?.errorMessages ?? []),
    ...Object.entries(upstream?.errors ?? {}).map(([field, message]) => `${field}: ${message}`),
  ];
}

export function IssueForm() {
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  // One key per issue the user is creating. Retrying after a failure reuses it, so a request that
  // reached Jira but whose answer was lost cannot create a second issue.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const mutation = useMutation({
    mutationFn: (body: ReturnType<typeof toRequestBody>) => createIssue(body, idempotencyKey),
  });

  const error = mutation.error instanceof ApiError ? mutation.error : undefined;
  const fieldErrors: FieldErrors = { ...(error ? serverFieldErrors(error) : {}), ...clientErrors };
  const jiraMessages = error?.code === 'UPSTREAM_REJECTED' ? upstreamMessages(error) : [];

  function setValue(name: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setClientErrors((current) => ({ ...current, [name]: undefined }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const body = toRequestBody(values);
    const parsed = issueCreateSchema.safeParse(body);
    if (!parsed.success) {
      setClientErrors(
        collectFieldErrors(
          parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        ),
      );
      return;
    }
    setClientErrors({});
    mutation.mutate(body);
  }

  function reset() {
    mutation.reset();
    setValues(EMPTY);
    setClientErrors({});
    setIdempotencyKey(crypto.randomUUID());
  }

  if (mutation.data) {
    const { issueKey, browseUrl, deduplicated } = mutation.data;
    return (
      <div className={styles.result} role="status">
        <h2 className={styles.resultTitle}>
          {deduplicated ? 'This issue was already created' : 'Issue created'}
        </h2>
        <p>
          <a href={browseUrl} target="_blank" rel="noopener noreferrer">
            {issueKey}
          </a>
        </p>
        <button type="button" className={styles.button} onClick={reset}>
          Create another issue
        </button>
      </div>
    );
  }

  const field = (name: keyof FormValues, label: string, hint?: string, required = false) => {
    const id = `issue-${name}`;
    const message = fieldErrors[name];
    return (
      <div className={styles.field}>
        <label htmlFor={id} className={styles.label}>
          {label}
          {required && <span aria-hidden="true"> *</span>}
        </label>
        {name === 'description' ? (
          <textarea
            id={id}
            className={styles.input}
            rows={6}
            value={values[name]}
            aria-invalid={message !== undefined}
            aria-describedby={message ? `${id}-error` : undefined}
            onChange={(event) => setValue(name, event.target.value)}
          />
        ) : (
          <input
            id={id}
            className={styles.input}
            value={values[name]}
            required={required}
            aria-invalid={message !== undefined}
            aria-describedby={message ? `${id}-error` : undefined}
            onChange={(event) => setValue(name, event.target.value)}
          />
        )}
        {hint && !message && <span className={styles.hint}>{hint}</span>}
        {message && (
          <span id={`${id}-error`} className={styles.error}>
            {message}
          </span>
        )}
      </div>
    );
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {error && (
        <div className={styles.alert} role="alert">
          <strong>{error.message}</strong>
          {jiraMessages.length > 0 && (
            <ul>
              {jiraMessages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {field('projectKey', 'Project key', 'For example PROJ', true)}
      {field('issueType', 'Issue type', 'A name such as Task or Bug, or a numeric id', true)}
      {field('summary', 'Summary', undefined, true)}
      {field(
        'description',
        'Description',
        'Blank lines start a new paragraph; lines beginning "- " become bullets',
      )}
      {field('labels', 'Labels', 'Separate with commas or spaces')}
      {field('priority', 'Priority', 'Optional. A name such as High, or a numeric id')}
      {field(
        'assigneeAccountId',
        'Assignee account id',
        'Optional. The Atlassian account id, not an email',
      )}
      {field('parentKey', 'Parent issue', 'Optional. For sub-tasks, such as PROJ-12')}

      <button type="submit" className={styles.button} disabled={mutation.isPending}>
        {mutation.isPending ? 'Creating…' : 'Create issue'}
      </button>
    </form>
  );
}
