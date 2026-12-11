export type CheckState = 'up' | 'down' | 'unreachable';

export interface CheckResult {
  state: CheckState;
  httpStatus?: number;
}

// A 503 from /readyz is an expected answer ("not ready"), not an exception, so it is returned as data.
export async function fetchCheck(path: string): Promise<CheckResult> {
  try {
    const response = await fetch(path, { headers: { Accept: 'application/json' } });
    return { state: response.ok ? 'up' : 'down', httpStatus: response.status };
  } catch {
    return { state: 'unreachable' };
  }
}
