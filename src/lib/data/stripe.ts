/** Stripe Payment Links + Buy Buttons for the three SAT packages (live). */
import type { Tier } from "@/lib/core/payments";

export const STRIPE_PUBLISHABLE_KEY =
  "pk_live_51SVWlBDXixO7DEDLrWCRJTGJ7dezGlppF6yfnU6FxJzPH3Cuu08OkXDtdVh837yvodbI6E5YXsNJzcQkKJ2WGKVL001V8Pkkle";

export const STRIPE_BUY_BUTTONS: Record<Tier, string> = {
  standard: "buy_btn_1U2qctDXixO7DEDLgrh7ajN7", // $190
  pro: "buy_btn_1U2qUYDXixO7DEDL6viNlsYe", // $450
  premium: "buy_btn_1U2qbuDXixO7DEDLIpsaWnrF", // $890
};

export const STRIPE_PAYMENT_LINKS: Record<Tier, string> = {
  standard: "https://buy.stripe.com/8x27sL3mm6ht9k1eqY83C03", // $190
  pro: "https://buy.stripe.com/6oUeVdbSSaxJdAhbeM83C00", // $450
  premium: "https://buy.stripe.com/00w3cv7CC8pB9k12Ig83C02", // $890
};
