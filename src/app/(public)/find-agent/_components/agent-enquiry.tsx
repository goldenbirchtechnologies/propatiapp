"use client";

import { useTranslations } from 'next-intl';
import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2, MessageSquare } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import e from "../../_components/editorial.module.css";
import { cn } from "@/lib/utils";

type EnquiryAgent = {
  id: string;
  name: string;
  professionalTitle: string;
  services: string[];
};

type SubmissionState =
  | { status: "idle" }
  | { status: "sending" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

function EnquiryForm({
  agent,
  idPrefix,
  onSuccess,
}: {
  agent: EnquiryAgent;
  idPrefix: string;
  onSuccess?: (message: string) => void;
}) {
  const copyText = useTranslations();

  const [state, setState] = React.useState<SubmissionState>({ status: "idle" });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ status: "sending" });

    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const response = await fetch(`/api/public/agents/${encodeURIComponent(agent.id)}/enquire`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(formData.get("name") ?? "").trim(),
          email: String(formData.get("email") ?? "").trim(),
          phone: String(formData.get("phone") ?? "").trim() || undefined,
          interest: String(formData.get("interest") ?? "").trim() || undefined,
          message: String(formData.get("message") ?? "").trim(),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || copyText('propertyTools.yourEnquiryCouldNotBeSentPleaseTryAgain'));
      }

      const message = `Your enquiry was sent to ${agent.name}.`;
      setState({ status: "success", message });
      form.reset();
      onSuccess?.(message);
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : copyText('discovery.yourEnquiryCouldNotBeSent'),
      });
    }
  }

  if (state.status === "success") {
    return (
      <div className="py-3 text-center" role="status">
        <span className="mx-auto grid size-11 place-items-center rounded-full bg-primary/12 text-primary">
          <CheckCircle2 className="size-5" aria-hidden />
        </span>
        <p className="mt-4 text-base font-semibold text-foreground">{copyText('discovery.enquirySent')}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
          {state.message} {copyText('propertyTools.theAgentCanReplyDirectlyToTheContactDetails')}
        </p>
      </div>
    );
  }

  return (
    <form className={`${e.fields} space-y-4`} onSubmit={handleSubmit}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-name`} className="text-sm font-medium text-foreground">
            {copyText('common.fullName')}
          </label>
          <Input
            id={`${idPrefix}-name`}
            name="name"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            placeholder={copyText('workflow.name')}
            className="mt-1.5 h-11 border-border bg-background px-3 text-foreground placeholder:text-muted-foreground focus-visible:bg-background"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-phone`} className="text-sm font-medium text-foreground">
            {copyText('common.phone')} <span className="font-normal text-muted-foreground">{copyText('workspace.optional')}</span>
          </label>
          <Input
            id={`${idPrefix}-phone`}
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="0801 234 5678"
            className="mt-1.5 h-11 border-border bg-background px-3 text-foreground placeholder:text-muted-foreground focus-visible:bg-background"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-email`} className="text-sm font-medium text-foreground">
          {copyText('common.email')}
        </label>
        <Input
          id={`${idPrefix}-email`}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          className="mt-1.5 h-11 border-border bg-background px-3 text-foreground placeholder:text-muted-foreground focus-visible:bg-background"
        />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-interest`} className="text-sm font-medium text-foreground">
          {copyText('listingActions.whatCanNameHelpWith', { name: agent.name.split(' ')[0] })}
        </label>
        <select
          id={`${idPrefix}-interest`}
          name="interest"
          defaultValue=""
          className="mt-1.5 h-11 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.generalPropertyEnquiry')}</option>
          {agent.services.map((service) => (
            <option key={service} value={service}>
              {service}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-message`} className="text-sm font-medium text-foreground">
          {copyText('discovery.enquiry')}
        </label>
        <Textarea
          id={`${idPrefix}-message`}
          name="message"
          required
          minLength={20}
          maxLength={2000}
          rows={4}
          placeholder={copyText('discovery.describeThePropertyLocationBudgetAndTimelineYouHave')}
          className="mt-1.5 min-h-28 border-border bg-background px-3 py-2.5 text-foreground placeholder:text-muted-foreground focus-visible:bg-background"
        />
      </div>

      {state.status === "error" ? (
        <div
          className="flex items-start gap-2 rounded-[var(--radius-btn)] border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{state.message}</span>
        </div>
      ) : null}

      <Button specular type="submit" disabled={state.status === "sending"} className={`${e.button} w-full`}>
        {state.status === "sending" ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <MessageSquare className="size-4" aria-hidden />
        )}
        {state.status === "sending" ? copyText('discovery.sendingEnquiry') : copyText('discovery.sendEnquiry')}
      </Button>
      <p className="text-center text-xs leading-5 text-muted-foreground">
        {copyText('propertyTools.yourContactDetailsAreUsedOnlyToReplyTo')}
      </p>
    </form>
  );
}

export function AgentEnquiryDialog({
  agent,
  className,
  triggerLabel = "Enquire",
}: {
  agent: EnquiryAgent;
  className?: string;
  triggerLabel?: string;
}) {
  const copyText = useTranslations();

  const [completed, setCompleted] = React.useState<string | null>(null);

  return (
    <Dialog onOpenChange={(open) => !open && setCompleted(null)}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={cn(
            "h-10 border-border bg-background px-4 text-foreground hover:bg-muted",
            className
          )}
        >
          <MessageSquare className="size-4" aria-hidden />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[min(92dvh,44rem)] max-w-xl rounded-[14px] border-border bg-popover p-5 sm:p-6 max-sm:top-auto max-sm:bottom-0 max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-[18px]">
        <DialogHeader className="-mx-5 -mt-5 px-5 py-4 pr-14 sm:-mx-6 sm:-mt-6 sm:px-6">
          <DialogTitle>{copyText('discovery.enquireWith')} {agent.name}</DialogTitle>
          <DialogDescription>
            {copyText('listingActions.titleTheEnquiryIsRoutedThroughPropatiBox', { title: agent.professionalTitle })}
          </DialogDescription>
        </DialogHeader>
        {completed ? (
          <div className="pb-2 text-center" role="status">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-primary/12 text-primary">
              <CheckCircle2 className="size-5" aria-hidden />
            </span>
            <p className="mt-4 text-base font-semibold text-foreground">{copyText('discovery.enquirySent')}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
              {completed} {copyText('propertyTools.theAgentCanReplyToTheContactDetailsYou')}
            </p>
            <DialogClose asChild>
              <Button type="button" className="mt-5">
                {copyText('common.close')}
              </Button>
            </DialogClose>
          </div>
        ) : (
          <EnquiryForm
            agent={agent}
            idPrefix={`card-enquiry-${agent.id}`}
            onSuccess={setCompleted}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function AgentEnquiryPanel({ agent }: { agent: EnquiryAgent }) {
  const copyText = useTranslations();

  return (
    <section id="enquire" aria-labelledby="enquire-heading" className={e.panel}>
      <h2 id="enquire-heading">{copyText('discovery.sendAnEnquiry')}</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {copyText('listingActions.tellNameWhatYouReLookingFor', { name: agent.name.split(' ')[0] })}
      </p>
      <div className="mt-5">
        <EnquiryForm agent={agent} idPrefix={`profile-enquiry-${agent.id}`} />
      </div>
    </section>
  );
}
