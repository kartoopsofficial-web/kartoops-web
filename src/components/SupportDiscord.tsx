import { Check, Copy, ExternalLink, MessageSquare, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SupportMessage } from '../types';
import { BLUEPRINT_LIMITS, sanitizeText } from '../utils/validation';

const FALLBACK_DISCORD_INVITE = 'https://discord.gg/SS9YpekrD';

interface SupportDiscordProps {
  messages: SupportMessage[];
  senderName: string;
  prefillMessage?: string;
  onSendMessage: (body: string, relayedToDiscord: boolean, botReply?: string) => void;
}

const QUICK_HELP_TOPICS = [
  { label: 'Track my order', text: 'Hi, please share the latest courier update for my recent order.' },
  { label: 'Payment / COD help', text: 'I need assistance with my UPI / COD payment verification.' },
  { label: 'Return or replace', text: 'I would like help initiating a replacement or return.' },
];

export function SupportDiscord({
  messages,
  senderName,
  prefillMessage,
  onSendMessage,
}: SupportDiscordProps) {
  const [draft, setDraft] = useState(prefillMessage || '');
  const [category, setCategory] = useState('Order Support');
  const [discordConfig, setDiscordConfig] = useState<{
    webhookConfigured: boolean;
    inviteUrl: string;
    channelName: string;
  }>({
    webhookConfigured: false,
    inviteUrl: FALLBACK_DISCORD_INVITE,
    channelName: '#admin-support',
  });
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (prefillMessage) {
      setDraft(prefillMessage);
    }
  }, [prefillMessage]);

  useEffect(() => {
    fetch('/api/discord/config')
      .then((r) => r.json())
      .then((data) => {
        setDiscordConfig({
          webhookConfigured: Boolean(data.webhookConfigured),
          inviteUrl:
            typeof data.inviteUrl === 'string' && data.inviteUrl.trim().length > 0
              ? data.inviteUrl
              : FALLBACK_DISCORD_INVITE,
          channelName: typeof data.channelName === 'string' ? data.channelName : '#admin-support',
        });
      })
      .catch(() => {
        // retain default Discord server invite
      });
  }, []);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(discordConfig.inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = sanitizeText(draft, BLUEPRINT_LIMITS.supportBodyMax);
    if (body.length < 2) return;

    setSending(true);
    setDraft('');
    try {
      const resp = await fetch('/api/discord/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: senderName || 'Customer',
          message: body,
          category,
        }),
      });
      const data = (await resp.json()) as {
        relayedToDiscord?: boolean;
        replyPreview?: string;
      };
      onSendMessage(body, Boolean(data.relayedToDiscord), data.replyPreview);
    } catch {
      onSendMessage(body, false, 'Saved in support chat queue.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-labelledby="support-heading" className="space-y-8">
      <div className="border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Customer Support &amp; Community Bridge
        </p>
        <h1
          id="support-heading"
          className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white"
        >
          Live Support Chat &amp; Discord Server Integration
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Support Chat */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Support Desk Thread
              </h2>
            </div>
            <select
              aria-label="Support topic"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="Order Support">Order Support</option>
              <option value="UPI / COD Billing">UPI / COD Billing</option>
              <option value="Product Feedback">Product Feedback</option>
              <option value="Project Workspace">Project Workspace</option>
            </select>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5 max-h-[420px]">
            {messages.map((msg) => {
              const isCustomer = msg.senderRole === 'customer';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}
                >
                  <span className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {msg.senderName}
                    {msg.relayedToDiscord ? ' · Synced to Discord' : ''}
                  </span>
                  <div
                    className={`max-w-lg rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      isCustomer
                        ? 'bg-blue-700 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200'
                    }`}
                  >
                    {msg.body}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-200 px-4 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_HELP_TOPICS.map((topic) => (
                <button
                  key={topic.label}
                  type="button"
                  onClick={() => setDraft(topic.text)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {topic.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex gap-3 p-4"
          >
            <input
              type="text"
              aria-label="Write a customer support message"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask about order delivery, payment verification, or community feedback..."
              className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Send
            </button>
          </form>
        </div>

        {/* Discord Community & Webhook Bridge Card */}
        <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Discord Server Channel
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
              Real-Time Community &amp; Escalation
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Messages sent here automatically forward to{' '}
              <span className="font-mono font-medium">{discordConfig.channelName}</span> when your
              Discord webhook is configured in server environment secrets.
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Webhook Bridge</span>
              <span
                className={`font-medium ${
                  discordConfig.webhookConfigured
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {discordConfig.webhookConfigured ? 'Connected' : 'Awaiting Webhook Secret'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Target Channel</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">
                {discordConfig.channelName}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <a
              href={discordConfig.inviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              Join Discord Server
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copiedInvite ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Invite Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Invite ({discordConfig.inviteUrl.replace('https://', '')})
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
