import { IssueForm } from '../features/jira-issues/index.js';

export function CreateIssuePage() {
  return (
    <div>
      <h1>Create a Jira issue</h1>
      <p>
        The issue is created in Jira using the server's credentials. Fields marked with * are
        required.
      </p>
      <IssueForm />
    </div>
  );
}
