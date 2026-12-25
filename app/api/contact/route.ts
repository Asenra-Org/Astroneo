import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(160),
  subject: z.string().trim().min(2, 'Please enter a subject').max(180),
  message: z.string().trim().min(5, 'Please write a short message').max(4000),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = contactSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Invalid form input' },
        { status: 400 }
      );
    }

    const { name, email, subject, message } = parsed.data;
    const createdAt = new Date().toISOString();

    const docRef = await adminDb.collection('contact_messages').add({
      name,
      email,
      subject,
      message,
      status: 'new',
      createdAt,
    });

    // Optional email forwarding if RESEND_API_KEY is configured in Vercel
    let emailSent = false;
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.CONTACT_FROM_EMAIL || 'Astroneo Contact <onboarding@resend.dev>',
            to: ['contact@astroneo.space'],
            reply_to: email,
            subject: `[Astroneo Contact] ${subject}`,
            text: `From: ${name} <${email}>\nSubject: ${subject}\n\n${message}\n\nMessage ID: ${docRef.id}`,
          }),
        });
        emailSent = res.ok;
      } catch (mailErr) {
        console.warn('Optional Resend forward failed (message still saved in Firestore):', mailErr);
      }
    }

    return NextResponse.json({
      success: true,
      id: docRef.id,
      emailForwarded: emailSent,
      message: 'Message received! We will get back to you soon.',
    });
  } catch (err: unknown) {
    console.error('Contact API error:', err);
    return NextResponse.json(
      { success: false, error: 'Could not send message right now. Please email contact@astroneo.space directly.' },
      { status: 500 }
    );
  }
}
