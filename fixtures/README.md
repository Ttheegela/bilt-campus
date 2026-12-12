# Recorded Bilt Member MCP responses

The public Netlify copy plays these instead of calling Bilt. Each file is the `data` part of one read tool's
response, recorded Sat Dec 12, 2026 from a real member account and then scrubbed by hand:

- Names, ids, account and card identifiers, exact balances, payment amounts and dates, and the credit score are
  replaced with plausible fakes. No card digits or addresses of the member appear anywhere.
- `model_guidance` is dropped (Bilt marks it private) and member-specific links are replaced with public Bilt pages.
- Restaurant results are public business listings from Bilt's own search; personal ranking hints ("similar to
  places this member books") are removed.

Raw recordings never enter the repo: the live recorder writes them to `fixtures/raw/`, which is gitignored.
