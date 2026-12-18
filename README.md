# Email log

A Mailflare app that lists every email sent through Cloudflare Email Sending, with its delivery status
(delivered, retrying, bounced, failed, rejected, spam complaint).

Cloudflare publishes Email Sending lifecycle events to a Cloudflare Queue. This app pulls that queue over HTTP
on Mailflare's `frequent` schedule, stores the events in its own tables, and shows them at `/email-log`
(primary administrator only). The sidebar filters by status and links to the Settings page; the header search filters by recipient or subject.

## Cloudflare setup

1. Create a queue and add an HTTP pull consumer to it.
2. For each sending domain, subscribe the queue to the Email Sending source with events
   `message.delivered, message.deferred, message.bounced, message.failed, message.rejected, message.complained`.
3. Create an API token with Account, Queues, Edit.
4. Open `/email-log`, choose **Settings** in the sidebar, and enter the account ID, queue ID and token.

The token is stored encrypted by Mailflare and is never returned by the app's API.

## Data

Events carry recipient addresses and subjects. The log is limited to the primary administrator and rows older than
the retention setting (90 days by default, 7 to 730) are deleted daily.

## Tests

```bash
node --test tests/*.test.mjs
```

`icon.svg` is the source of `icon.png` (256 px, rendered with cairosvg).
