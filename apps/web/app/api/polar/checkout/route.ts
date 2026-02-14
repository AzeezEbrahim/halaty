import { Polar } from '@polar-sh/sdk';
import { NextResponse, type NextRequest } from 'next/server';

const polar = new Polar({
  accessToken: process.env.POLAR_ACCESS_TOKEN!,
  server: process.env.NODE_ENV === 'production' ? 'production' : 'sandbox',
});

const successUrl = `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/settings/billing/success`;

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const products = url.searchParams.getAll('products');

  if (products.length === 0) {
    return NextResponse.json({ error: 'Missing products in query params' }, { status: 400 });
  }

  // Build success URL with checkout ID placeholder
  const success = new URL(successUrl);
  success.searchParams.set('checkoutId', '{CHECKOUT_ID}');

  try {
    const result = await polar.checkouts.create({
      products,
      successUrl: decodeURI(success.toString()),
      customerId: url.searchParams.get('customerId') ?? undefined,
      externalCustomerId: url.searchParams.get('customerExternalId') ?? undefined,
      customerEmail: url.searchParams.get('customerEmail') ?? undefined,
      customerName: url.searchParams.get('customerName') ?? undefined,
    });

    return NextResponse.redirect(result.url);
  } catch (error) {
    console.error('[Polar Checkout] Error creating checkout:', error);

    // Extract the actual Polar error message
    let message = 'Failed to create checkout session';
    if (error instanceof Error) {
      // Polar SDK errors often have detail in the message or cause
      message = error.message;
    }

    // Redirect back to billing page with error
    const billingUrl = new URL(
      '/dashboard/settings/billing',
      process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
    );
    billingUrl.searchParams.set('error', message);
    return NextResponse.redirect(billingUrl.toString());
  }
}
