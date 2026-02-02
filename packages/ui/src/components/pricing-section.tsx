"use client";
import { Button } from "@workspace/ui/components/button";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { CheckCircleIcon, StarIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import React from "react";
import { type FREQUENCY, FrequencyToggle } from "@workspace/ui/components/frequency-toggle";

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
	currency?: string;
}

export function PricingSection({
	plans,
	heading,
	description,
	currency = "SAR",
	...props
}: PricingSectionProps) {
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
				<FrequencyToggle frequency={frequency} setFrequency={setFrequency} />
			</div>
			<div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-3 pt-4">
				{plans.map((plan) => (
					<PricingCard frequency={frequency} key={plan.name} plan={plan} currency={currency} />
				))}
			</div>
		</div>
	);
}

type PricingCardProps = React.ComponentProps<"div"> & {
	plan: Plan;
	frequency?: FREQUENCY;
	currency?: string;
};

export function PricingCard({
	plan,
	className,
	frequency = "monthly",
	currency = "SAR",
	...props
}: PricingCardProps) {
	const renderButton = () => {
		const buttonContent = plan.btn.loading ? (
			<>
				<Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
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
				plan.highlighted && "scale-105",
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
				<div className="absolute top-2 right-2 z-10 flex items-center gap-2">
					{plan.badge && (
						<p className="flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs">
							{plan.highlighted && <StarIcon className="h-3 w-3 fill-current" />}
							{plan.badge}
						</p>
					)}
					{!plan.badge && plan.highlighted && (
						<p className="flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs">
							<StarIcon className="h-3 w-3 fill-current" />
							Popular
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
							% off
						</p>
					)}
				</div>

				<div className="font-medium text-lg">{plan.name}</div>
				<p className="font-normal text-muted-foreground text-sm">{plan.info}</p>
				<h3 className="mt-6 mb-1 flex items-end gap-1">
					<span className="font-extrabold text-3xl">
						{plan.price.monthly > 0
							? `${frequency === "yearly" ? Math.round(plan.price.yearly / 12) : plan.price.monthly} ${currency}`
							: "Free"}
					</span>
					<span className="text-muted-foreground">
						{plan.price.monthly > 0 ? "/month" : ""}
					</span>
				</h3>
				{plan.price.monthly > 0 && (
					<p className="text-xs text-muted-foreground mb-1">
						≈ ${Math.round((frequency === "yearly" ? plan.price.yearly / 12 : plan.price.monthly) / 3.75)} USD
					</p>
				)}
				{frequency === "yearly" && plan.price.monthly > 0 && (
					<p className="text-xs text-muted-foreground">
						Billed {plan.price.yearly} {currency}/year
					</p>
				)}
			</div>
			<div
				className={cn(
					"space-y-4 px-4 pt-6 pb-8 text-muted-foreground text-sm",
					plan.highlighted && "bg-muted/10"
				)}
			>
				{plan.features.map((feature, index) => (
					<div className="flex items-center gap-2" key={index}>
						<CheckCircleIcon className="h-4 w-4 text-foreground" />
						<TooltipProvider>
							<Tooltip delayDuration={0}>
								<TooltipTrigger asChild>
									<p
										className={cn(feature.tooltip && "cursor-pointer border-b")}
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
