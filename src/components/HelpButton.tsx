import { useEffect, useState } from 'react';
import { LifeBuoy, MessageCircle } from 'lucide-react';
import { Button, Modal, toast } from './ui';
import { api, ApiError } from '../lib/api';
import { useRouter } from '../lib/router';

interface Contact {
  whatsappLink?: string | null;
  whatsapp?: string | null;
  bookingUrl?: string | null;
  supportEmail?: string | null;
}

/** "Stuck? Help" — logs where the user got stuck and offers WhatsApp / phone. */
export function HelpButton() {
  const { path } = useRouter();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [c, setC] = useState<Contact | null>(null);
  useEffect(() => {
    if (open && !c) api.get<Contact>('/contact').then(setC).catch(() => setC({}));
  }, [open, c]);
  if (path.startsWith('/admin')) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setSent(false);
        }}
        className="fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-cream shadow-lift hover:bg-ink-2"
      >
        <LifeBuoy className="size-4 text-gold" /> Stuck? Help
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="We'll get you unstuck">
        {sent ? (
          <p className="text-sm text-muted">Got it. A real person will reply by email, usually within a few business hours.</p>
        ) : (
          <>
            <p className="text-sm text-muted">Tell us what you were trying to do. We'll see which screen you're on.</p>
            <textarea className="mt-3 min-h-28 w-full rounded-xl border border-line bg-white p-3 text-sm" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. I can't find where to download my legal packet" />
            <Button
              className="mt-3"
              loading={busy}
              disabled={msg.trim().length < 3}
              onClick={async () => {
                setBusy(true);
                try {
                  await api.post('/help', { message: msg, page: path });
                  setSent(true);
                  setMsg('');
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : 'Could not send.', 'bad');
                }
                setBusy(false);
              }}
            >
              Send to support
            </Button>
          </>
        )}
        {c?.whatsappLink || c?.whatsapp ? (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            {c.whatsappLink ? (
              <Button variant="outline" size="sm" onClick={() => window.open(c.whatsappLink!, '_blank', 'noopener')} icon={<MessageCircle className="size-4" />}>
                WhatsApp concierge
              </Button>
            ) : null}
            {c.whatsapp ? (
              <Button variant="quiet" size="sm" onClick={() => (window.location.href = `tel:${c.whatsapp}`)}>
                Call {c.whatsapp}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
