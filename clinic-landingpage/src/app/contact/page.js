'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Send, Phone, Mail, MapPin, MessageCircle, Facebook, Instagram } from 'lucide-react';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useLanguage } from '../context/LanguageContext';
import { clinicPhoneHref, translations } from '../lib/translations';
import { INSTAGRAM_URL, FACEBOOK_URL, WHATSAPP_URL } from '@/lib/socialLinks';

export default function ContactPage() {
  const { language } = useLanguage();
  const t = translations[language];

 const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    message: '',
  });
  const [status, setStatus] = useState({ sending: false, success: null, message: '' });

  const handleInputChange = (e) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.fullName || !formData.email || !formData.message) {
      setStatus({ sending: false, success: false, message: 'Please fill out all fields.' });
      return;
    }

    setStatus({ sending: true, success: null, message: 'Sending...' });

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (response.ok) {
        setStatus({ sending: false, success: true, message: result.message });
        setFormData({ fullName: '', email: '', message: '' }); // Clear form
      } else {
        throw new Error(result.message || 'Something went wrong.');
      }
    } catch (error) {
      setStatus({ sending: false, success: false, message: error.message });
    }
  };
  const ContactLink = ({ icon: Icon, href, label, ariaLabel }) => (
    <div className="flex items-center space-x-3 text-sm">
      <Icon className="h-5 w-5 text-primary" />
      <a href={href} aria-label={ariaLabel} className="hover:underline text-muted-foreground">
        {label}
      </a>
    </div>
  );

  return (
    <div className="container mx-auto px-4 py-8 md:py-12 mt-2">
      <section className="text-center mb-12">
        <h1 className="text-4xl md:text-5xl font-bold text-primary tracking-tight">{t.contactHeadline}</h1>
        <p className="mt-4 max-w-2xl mx-auto text-lg text-muted-foreground">{t.contactSubtext}</p>
      </section>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Contact Info Cards */}
        <div className="space-y-6">
          {/* Direct Contact Card */}
          <Card className="shadow-lg">
            <CardContent className="p-6 space-y-4">
              <CardTitle className="text-2xl">{t.contactDirectTitle}</CardTitle>
              <ContactLink icon={Phone} href={clinicPhoneHref} label={t.PHONE_NUMBER} ariaLabel={t.phoneLabel} />
              <ContactLink icon={Mail} href={`mailto:${t.EMAIL}`} label={t.EMAIL} ariaLabel={t.emailLabel} />
              <ContactLink icon={MessageCircle} href={WHATSAPP_URL} label={t.whatsappLabel} ariaLabel={t.whatsappLabel} />
              <ContactLink icon={Instagram} href={INSTAGRAM_URL} label={t.instagramLabel} ariaLabel={t.instagramLabel} />
              <ContactLink icon={Facebook} href={FACEBOOK_URL} label={t.facebookLabel} ariaLabel={t.facebookLabel} />
            </CardContent>
          </Card>

          {/* Location Card */}
          <Card className="shadow-lg">
            <CardContent className="p-6 space-y-4">
              <CardTitle className="text-2xl flex items-center">
                <MapPin className="h-7 w-7 text-primary mr-3" />
                {t.contactLocationTitle}
              </CardTitle>
              <p className="text-lg text-muted-foreground">{t.addressValue}</p>
              <Button asChild variant="outline">
                <Link href="/get-directions/">{t.navGetDirections}</Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Contact Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <Card className="shadow-lg">
            <CardContent className="p-6 space-y-4">
              <CardTitle className="text-2xl">{t.contactFormTitle}</CardTitle>

              <div className="space-y-2">
                <Label htmlFor="fullName" className="text-base">{t.formFullNameLabel}</Label>
                <Input id="fullName" placeholder={t.formFullNamePlaceholder} required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="text-base">{t.formEmailLabel}</Label>
                <Input id="email" type="email" placeholder={t.formEmailPlaceholder} required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="message" className="text-base">{t.formMessageLabel}</Label>
                <Textarea id="message" rows={5} placeholder={t.formMessagePlaceholder} required />
              </div>

              <Button type="submit" disabled={status.sending} className="w-full">
                <Send className="mr-2 h-5 w-5" />
                {status.sending ? t.formSending : t.formSubmit}
              </Button>

              {status.message && (
                <div className="mt-2 text-sm text-green-600 font-medium">
                  {status.message}
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </div>
    </div>
  );
}
