'use client';

import { useState } from 'react';
import { Loader2, Send, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

export default function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitted(false);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        toast.error(data?.error || 'Could not send message. Please try again.');
        return;
      }

      setSubmitted(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      toast.success('Message sent! We will get back to you within 1–2 business days.');
    } catch {
      toast.error('Network error. Please email contact@astroneo.space directly.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {submitted && (
        <div className="flex items-start gap-3 p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-200 text-sm font-body">
          <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-emerald-400" />
          <div>
            <p className="font-medium text-white">Message received</p>
            <p className="text-xs text-emerald-200/80 mt-0.5">
              Thanks for reaching out. Our team has saved your message and will reply by email soon.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div>
          <label
            className="block text-xs font-body font-medium text-muted uppercase tracking-widest mb-2"
            htmlFor="name"
          >
            Your Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
            placeholder="Jane Smith"
            className="w-full bg-white/5 border border-stroke rounded-xl p-3.5 text-text-primary font-body text-sm focus:outline-none focus:border-white/30 transition-all placeholder:text-text-primary/30 disabled:opacity-50"
          />
        </div>
        <div>
          <label
            className="block text-xs font-body font-medium text-muted uppercase tracking-widest mb-2"
            htmlFor="email"
          >
            Your Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={submitting}
            placeholder="you@example.com"
            className="w-full bg-white/5 border border-stroke rounded-xl p-3.5 text-text-primary font-body text-sm focus:outline-none focus:border-white/30 transition-all placeholder:text-text-primary/30 disabled:opacity-50"
          />
        </div>
      </div>

      <div>
        <label
          className="block text-xs font-body font-medium text-muted uppercase tracking-widest mb-2"
          htmlFor="subject"
        >
          Subject
        </label>
        <input
          id="subject"
          name="subject"
          type="text"
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          disabled={submitting}
          placeholder="e.g. Feature request, Bug report, Partnership..."
          className="w-full bg-white/5 border border-stroke rounded-xl p-3.5 text-text-primary font-body text-sm focus:outline-none focus:border-white/30 transition-all placeholder:text-text-primary/30 disabled:opacity-50"
        />
      </div>

      <div>
        <label
          className="block text-xs font-body font-medium text-muted uppercase tracking-widest mb-2"
          htmlFor="message"
        >
          Message
        </label>
        <textarea
          id="message"
          name="message"
          required
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={submitting}
          placeholder="Tell us what's on your mind..."
          className="w-full bg-white/5 border border-stroke rounded-xl p-3.5 text-text-primary font-body text-sm focus:outline-none focus:border-white/30 transition-all placeholder:text-text-primary/30 resize-none disabled:opacity-50"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center justify-center gap-2 bg-text-primary text-bg hover:bg-white rounded-full px-8 py-3.5 font-body font-medium text-sm transition-all duration-300 hover:shadow-[0_0_20px_rgba(255,255,255,0.15)] active:scale-[0.98] disabled:opacity-50"
      >
        {submitting ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            <span>Sending...</span>
          </>
        ) : (
          <>
            <Send size={15} />
            <span>Send Message</span>
          </>
        )}
      </button>
    </form>
  );
}
