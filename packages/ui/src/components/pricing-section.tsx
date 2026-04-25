"use client";
import { Button } from "@workspace/ui/components/button";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { CheckCircleIcon, XCircleIcon, StarIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import React from "react";
import { type FREQUENCY, FrequencyToggle } from "@workspace/ui/components/frequency-toggle";
import { SaudiRiyalIcon } from "@workspace/ui/components/icons";

export type PricingLabels = {
	popular: string;
	percentOff: string;
	free: string;
	perMonth: string;
	/** @deprecated kept for backward-compat; not rendered when locale is set. */
	usdApprox: string;
	billedYearly: string;
	monthly: string;
	yearly: string;
};

/**
 * Locale-aware currency display.
 *  - "ar" → render the SAR amount with the riyal symbol icon.
 *  - "en" (or anything else) → convert SAR → USD using `usdRate` and prefix `$`.
 *
 * Prices on `Plan.price.{monthly,yearly}` are always SAR — that's what Whop
 * sends us and what the database stores. Conversion happens only at render
 * time so the underlying numbers stay one-source-of-truth.
 */
export type PricingLocale = "ar" | "en";

export type Plan = {
	name: string;
	info: string;
	price: {
		monthly: number;
		yearly: number;
	};
	features: {
		text: string;
		tooltip?: string;
		excluded?: boolean;
	}[];
	btn: {
		text: string;
		href?: string;
		onClick?: () => void;
		disabled?: boolean;
		loading?: boolean;
	};
	highlighted?: boolean;
	badge?: string;
};

interface PricingSectionProps extends React.ComponentProps<"div"> {
	plans: Plan[];
	heading: string;
	description?: string;
	/** Display currency code, used in "billed yearly in {currency}" copy. */
	currency?: string;
	labels?: PricingLabels;
	/** "ar" → riyal symbol; "en" → USD-converted with $ prefix. Default "ar". */
	locale?: PricingLocale;
	/** SAR-per-USD rate used for EN-locale conversion. Default 3.75. */
	usdRate?: number;
}

const defaultLabels: PricingLabels = {
	popular: "Popular",
	percentOff: "% off",
	free: "Free",
	perMonth: "/month",
	usdApprox: "≈ ${amount}",
	billedYearly: "Billed {amount} {currency}/year",
	monthly: "Monthly",
	yearly: "Yearly",
};

export function PricingSection({
	plans,
	heading,
	description,
	currency = "SAR",
	labels,
	locale = "ar",
	usdRate = 3.75,
	...props
}: PricingSectionProps) {
	const l = { ...defaultLabels, ...labels };
	const [frequency, setFrequency] = React.useState<"monthly" | "yearly">(
		"monthly"
	);

	return (
		<div
			className={cn(
				"flex w-full flex-col items-center justify-center space-y-7 p-4",
				props.className
			)}
			{...props}
		>
			{heading && (
				<div className="mx-auto max-w-xl space-y-2">
					<h2 className="text-center font-bold text-2xl tracking-tight md:text-3xl lg:font-extrabold lg:text-4xl">
						{heading}
					</h2>
					{description && (
						<p className="text-center text-muted-foreground text-sm md:text-base">
							{description}
						</p>
					)}
				</div>
			)}

			<div className="relative z-20">
				<FrequencyToggle
					frequency={frequency}
					setFrequency={setFrequency}
					frequencyLabels={{ monthly: l.monthly, yearly: l.yearly }}
				/>
			</div>
			<div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-3 pt-4">
				{plans.map((plan) => (
					<PricingCard
						frequency={frequency}
						key={plan.name}
						plan={plan}
						currency={currency}
						labels={l}
						locale={locale}
						usdRate={usdRate}
					/>
				))}
			</div>
		</div>
	);
}

type PricingCardProps = React.ComponentProps<"div"> & {
	plan: Plan;
	frequency?: FREQUENCY;
	currency?: string;
	labels?: PricingLabels;
	locale?: PricingLocale;
	usdRate?: number;
};

export function PricingCard({
	plan,
	className,
	frequency = "monthly",
	currency = "SAR",
	labels,
	locale = "ar",
	usdRate = 3.75,
	...props
}: PricingCardProps) {
	const l = { ...defaultLabels, ...labels };
	const isAr = locale === "ar";

	// SAR is the source of truth on Plan.price; convert at render-time only.
	const monthlySar =
		frequency === "yearly" ? Math.round(plan.price.yearly / 12) : plan.price.monthly;
	const yearlySar = plan.price.yearly;
	const monthlyDisplay = isAr ? monthlySar : Math.round(monthlySar / usdRate);
	const yearlyDisplay = isAr ? yearlySar : Math.round(yearlySar / usdRate);
	const renderButton = () => {
		const buttonContent = plan.btn.loading ? (
			<>
				<Loader2Icon className="me-2 h-4 w-4 animate-spin" />
				{plan.btn.text}
			</>
		) : (
			plan.btn.text
		);

		if (plan.btn.href && !plan.btn.onClick) {
			return (
				<Button
					asChild
					className="w-full"
					variant={plan.highlighted ? "default" : "outline"}
				>
					<Link href={plan.btn.href}>{buttonContent}</Link>
				</Button>
			);
		}

		return (
			<Button
				className="w-full"
				variant={plan.highlighted ? "default" : "outline"}
				onClick={plan.btn.onClick}
				disabled={plan.btn.disabled || plan.btn.loading}
			>
				{buttonContent}
			</Button>
		);
	};

	return (
		<div
			className={cn(
				"relative flex w-full flex-col rounded-lg border shadow-sm",
				plan.highlighted && "md:scale-105",
				className
			)}
			key={plan.name}
			{...props}
		>
			<div
				className={cn(
					"rounded-t-lg border-b p-4",
					plan.highlighted && "bg-card dark:bg-card/80"
				)}
			>
				<div className="absolute top-2 end-2 z-10 flex items-center gap-2">
					{plan.badge && (
						<p className="flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs">
							{plan.highlighted && <StarIcon className="h-3 w-3 fill-current" />}
							{plan.badge}
						</p>
					)}
					{!plan.badge && plan.highlighted && (
						<p className="flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs">
							<StarIcon className="h-3 w-3 fill-current" />
							{l.popular}
						</p>
					)}
					{frequency === "yearly" && plan.price.monthly > 0 && (
						<p className="flex items-center gap-1 rounded-md border bg-primary px-2 py-0.5 text-primary-foreground text-xs">
							{Math.round(
								((plan.price.monthly * 12 - plan.price.yearly) /
									plan.price.monthly /
									12) *
									100
							)}
							{l.percentOff}
						</p>
					)}
				</div>

				<div className="font-medium text-lg">{plan.name}</div>
				<p className="font-normal text-muted-foreground text-sm">{plan.info}</p>
				<h3 className="mt-6 mb-1 flex items-end gap-1">
					<span className="font-extrabold text-3xl">
						{plan.price.monthly > 0 ? (
							isAr ? (
								<span className="inline-flex items-baseline gap-1">
									{monthlyDisplay}
									<SaudiRiyalIcon
										className="inline h-[0.7em] w-[0.7em] translate-y-[-0.05em]"
										strokeWidth={2.5}
									/>
								</span>
							) : (
								<span>${monthlyDisplay}</span>
							)
						) : (
							l.free
						)}
					</span>
					<span className="text-muted-foreground">
						{plan.price.monthly > 0 ? l.perMonth : ""}
					</span>
				</h3>
				{plan.price.monthly > 0 && frequency === "yearly" && (
					<div className="flex items-center justify-end text-xs text-muted-foreground mb-1">
						{isAr ? (
							<p className="inline-flex items-center gap-0.5">
								{l.billedYearly
									.replace("{amount}", String(yearlyDisplay))
									.replace("{currency}", "")
									.trim()}
								<SaudiRiyalIcon
									className="inline h-[0.85em] w-[0.85em]"
									strokeWidth={2.5}
								/>
							</p>
						) : (
							<p>
								{l.billedYearly
									.replace("{amount}", `$${yearlyDisplay}`)
									.replace("{currency}", "USD")
									.trim()}
							</p>
						)}
					</div>
				)}
			</div>
			<div
				className={cn(
					"space-y-3 px-4 pt-5 pb-7 text-sm",
					plan.highlighted && "bg-muted/10"
				)}
			>
				{plan.features.map((feature, index) => (
					<React.Fragment key={index}>
						{index > 0 && <div className="border-t border-border/40" />}
						<div className={cn(
							"flex items-center gap-2",
							feature.excluded && "opacity-45"
						)}>
							{feature.excluded ? (
								<XCircleIcon className="h-4 w-4 shrink-0 text-muted-foreground/70" />
							) : (
								<CheckCircleIcon className="h-4 w-4 shrink-0 text-primary" />
							)}
							<TooltipProvider>
								<Tooltip delayDuration={0}>
									<TooltipTrigger asChild>
										<p
											className={cn(
												"truncate",
												feature.excluded ? "text-muted-foreground line-through" : "text-foreground",
												feature.tooltip && "cursor-pointer border-b border-dashed"
											)}
										>
											{feature.text}
										</p>
									</TooltipTrigger>
									{feature.tooltip && (
										<TooltipContent>
											<p>{feature.tooltip}</p>
										</TooltipContent>
									)}
								</Tooltip>
							</TooltipProvider>
						</div>
					</React.Fragment>
				))}
			</div>
			<div
				className={cn(
					"mt-auto w-full rounded-b-lg border-t p-3",
					plan.highlighted && "bg-card dark:bg-card/80"
				)}
			>
				{renderButton()}
			</div>
		</div>
	);
}
