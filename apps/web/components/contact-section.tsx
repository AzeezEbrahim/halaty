"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { IconCheck, IconMail } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { Textarea } from "@workspace/ui/components/textarea";
import { useLocale } from "@/components/providers/locale-provider";
import { localizedHref } from "@/lib/i18n/routing";
import { contactAction } from "@/lib/actions/contact";
import { SUPPORT_EMAIL } from "@/lib/legal-content";

export function ContactSection() {
  const { t, locale } = useLocale();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isArabic = locale.startsWith("ar");
  const emailPlaceholder = isArabic ? "بريدك" : "yourmail@email.com";

  async function handleSubmit(formData: FormData) {
    setIsSubmitting(true);
    setError(null);

    try {
      const result = await contactAction(formData);
      if (result.success) {
        setIsSuccess(true);
      } else {
        setError(result.error || t("contact.error"));
      }
    } catch {
      setError(t("contact.error"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="relative mx-auto grid h-full w-full max-w-4xl rounded-2xl border md:grid-cols-[0.70fr_1fr]"
    >
      {/* Left side - Info */}
      <div className="col-span-1 flex flex-col space-y-4 border-b p-8 md:border-b-0 md:border-e">
        <h1 className="text-2xl font-medium tracking-wide md:text-3xl">
          {t("contact.hero.title")}
        </h1>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground md:text-base">
          {t("contact.hero.description")}
        </p>
        <p className="max-w-md text-xs leading-relaxed text-muted-foreground md:text-sm">
          {t("contact.panel.supportNote")}
        </p>

        {/* Email contact */}
        <div className="flex items-center gap-3 pt-4">
          <div className="rounded-lg border bg-card p-3 shadow-xs">
            <IconMail className="size-5" />
          </div>
          <div>
            <p className="font-medium">{t("contact.panel.emailLabel")}</p>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-xs text-muted-foreground hover:text-primary"
              dir="ltr"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="col-span-1 flex items-center p-8">
        {isSuccess ? (
          <div className="flex w-full flex-col items-center justify-center text-center">
            <div className="mb-4 inline-flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
              <IconCheck className="size-7" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight">
              {t("contact.success.title")}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              {t("contact.success.description")}
            </p>
            <Button asChild className="mt-6 min-w-36">
              <Link href={localizedHref(locale, "/")}>{t("contact.success.backHome")}</Link>
            </Button>
          </div>
        ) : (
          <form action={handleSubmit} className="w-full">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="name">{t("contact.form.name")}</FieldLabel>
                <Input
                  autoComplete="name"
                  id="name"
                  name="name"
                  placeholder={t("contact.form.namePlaceholder")}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="email">{t("contact.form.email")}</FieldLabel>
                <Input
                  autoComplete="email"
                  id="email"
                  inputMode="email"
                  name="email"
                  placeholder={emailPlaceholder}
                  required
                  type="email"
                  className={isArabic ? "text-right" : ""}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="subject">{t("contact.form.subject")}</FieldLabel>
                <Input
                  autoComplete="off"
                  id="subject"
                  name="subject"
                  placeholder={t("contact.form.subjectPlaceholder")}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="message">{t("contact.form.message")}</FieldLabel>
                <Textarea
                  autoComplete="off"
                  className="min-h-28 resize-y"
                  id="message"
                  name="message"
                  placeholder={t("contact.form.messagePlaceholder")}
                  required
                />
              </Field>
            </FieldGroup>

            {error ? (
              <p className="mt-4 text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}

            <Button className="mt-8 w-full" disabled={isSubmitting} type="submit">
              {isSubmitting ? t("contact.form.sending") : t("contact.form.send")}
            </Button>
          </form>
        )}
      </div>
    </motion.div>
  );
}