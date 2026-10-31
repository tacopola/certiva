// Emails sent during tests. tests/setup.ts routes Resend calls here
export interface SentEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export const outbox: SentEmail[] = [];

export function installOutbox() {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url !== "https://api.resend.com/emails") {
      throw new Error(`Unexpected network call in tests: ${url}`);
    }
    outbox.push(JSON.parse(String(init?.body)) as SentEmail);
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
}

// The newest email to this address, if any
export const lastEmailTo = (to: string) => [...outbox].reverse().find((e) => e.to === to);

// The token from the link in an invite or reset email
export function tokenIn(email: SentEmail | undefined): string {
  const token = email && /token=([\w-]+)/.exec(email.text)?.[1];
  if (!token) throw new Error("No link in email");
  return token;
}
