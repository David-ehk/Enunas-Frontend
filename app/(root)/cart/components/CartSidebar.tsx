'use client'

import { useState, useEffect, useRef } from 'react'
import { useCart } from '@/app/context/CartContext'
import { useWishlist } from '@/app/context/WishlistContext'
import Image from 'next/image'
import Link from 'next/link'
import { useShippingEstimate } from '@/hooks/useBrandShipping'
import { pickSuggestions } from '@/lib/cartSuggestions'
import { useBottomBarGlass } from '@/hooks/use-bottom-bar-glass'
import { hasMoreBelow } from '@/lib/scrollHint'
import { generateSlug } from '@/lib/product'
import { useCartShelf } from './useCartShelf'
import CartProductRow from './CartProductRow'
import WishFavourites from './WishFavourites'
import WarrantyNotice from '@/components/legal/WarrantyNotice'
import BrandShippingNotes from './BrandShippingNotes'

/* ─────────────────────────────────────────────────────────────────
   CSS from design_handoff_cart/cart/cart.css — embedded so it loads
   with the component. Cream surface only; prototype-only rules dropped.
───────────────────────────────────────────────────────────────── */
const css = `
.enu-cart {
  position: fixed; top: 0; right: 0; z-index: 9999;
  height: 100dvh; width: min(468px, 100vw);
  display: flex; flex-direction: column;
  background: #F5F5F0; color: #0A0A0A;
  font-family: var(--font-league-spartan), system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  transform: translateX(101%);
  transition: transform 720ms cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 0 80px rgba(0,0,0,0.22);
  --acc:    #370E4D;
  --hair-c: #E2E2DC;
  --muted:  #6B6B6B;
  --faint:  #9A9A93;
  --panel:  #FBFBF8;
  --ship:   #1A5A3C;
  --error:  #8B1E3F;
  --ease:   cubic-bezier(0.16, 1, 0.3, 1);
  --ease-q: cubic-bezier(0.25, 1, 0.5, 1);
}
.enu-cart.is-open { transform: translateX(0); }

/* Header */
.enu-cart-head {
  position: relative; flex: none;
  padding: 26px 30px 0;
  background: #F5F5F0;
}
.enu-cart-head::after {
  content: ""; display: block; height: 1px;
  background: var(--hair-c);
}
.enu-cart-head-top {
  display: flex; align-items: center; justify-content: space-between;
}
.enu-cart-tabs { display: flex; gap: 26px; }
.enu-cart-tab {
  position: relative; background: none; border: 0; padding: 0 0 16px; cursor: pointer;
  font-family: var(--font-Cormorant-Garamond), Georgia, serif;
  font-weight: 400; font-size: 23px; letter-spacing: 0.01em;
  color: var(--faint);
  transition: color 280ms var(--ease-q);
}
.enu-cart-tab .enu-tab-n {
  font-family: var(--font-league-spartan), system-ui, sans-serif;
  font-size: 10px; letter-spacing: 0.1em; vertical-align: super;
  margin-left: 5px; color: var(--faint); font-variant-numeric: tabular-nums;
}
.enu-cart-tab::after {
  content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1px;
  background: var(--acc); transform: scaleX(0); transform-origin: left;
  transition: transform 420ms var(--ease);
}
.enu-cart-tab:hover { color: var(--muted); }
.enu-cart-tab[aria-selected="true"] { color: #0A0A0A; }
.enu-cart-tab[aria-selected="true"] .enu-tab-n { color: var(--acc); }
.enu-cart-tab[aria-selected="true"]::after { transform: scaleX(1); }
.enu-cart-close {
  background: none; border: 0; color: var(--muted); padding: 6px;
  margin: -6px -6px 8px 0; cursor: pointer;
  display: flex; transition: color 240ms var(--ease-q), transform 360ms var(--ease);
}
.enu-cart-close:hover { color: #0A0A0A; transform: rotate(90deg); }


/* Item list */
.enu-cart-scroll { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.enu-more {
  position: absolute; left: 50%; bottom: 12px; margin-left: -20px; z-index: 2;
  width: 40px; height: 40px; border-radius: 50%; padding: 0; cursor: pointer;
  display: grid; place-items: center; color: #0A0A0A;
  /* Liquid glass, as on the gallery's GlassCursor. */
  background: radial-gradient(circle at 30% 24%, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.14) 55%, rgba(255,255,255,0.06) 100%);
  -webkit-backdrop-filter: blur(7px) saturate(1.7); backdrop-filter: blur(7px) saturate(1.7);
  border: 1px solid rgba(255,255,255,0.75);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -10px 18px rgba(10,10,10,0.08), 0 8px 24px rgba(10,10,10,0.1);
  opacity: 0; transform: translateY(8px); visibility: hidden;
  transition: opacity 300ms var(--ease-q), transform 500ms var(--ease), visibility 300ms;
}
.enu-more[data-show="true"] { opacity: 1; transform: translateY(0); visibility: visible; }
.enu-more svg { animation: enuNudge 3200ms var(--ease-q) infinite; }
@keyframes enuNudge { 0%, 100% { transform: translateY(-1px); } 50% { transform: translateY(2px); } }
.enu-more:focus-visible { outline: 1px solid var(--acc); outline-offset: 2px; }
.enu-cart-body {
  flex: 1; overflow-y: auto; padding: 6px 30px 24px; background: #F5F5F0;
  scrollbar-width: none;
}
.enu-cart-body::-webkit-scrollbar { width: 0; }

.enu-item {
  display: grid; grid-template-columns: 92px 1fr; gap: 18px;
  padding: 26px 0; border-bottom: 1px solid var(--hair-c);
  opacity: 0; transform: translateY(14px);
  animation: enuItemIn 620ms cubic-bezier(0.16,1,0.3,1) forwards;
}
.enu-item:nth-child(1) { animation-delay: 80ms; }
.enu-item:nth-child(2) { animation-delay: 160ms; }
.enu-item:nth-child(3) { animation-delay: 240ms; }
.enu-item:nth-child(4) { animation-delay: 320ms; }
@keyframes enuItemIn { to { opacity: 1; transform: translateY(0); } }
.enu-item.removing { animation: enuItemOut 420ms cubic-bezier(0.16,1,0.3,1) forwards; }
@keyframes enuItemOut { to { opacity: 0; transform: translateX(40px); } }

.enu-item-media {
  position: relative; width: 92px; height: 120px;
  background: var(--panel); overflow: hidden; flex-shrink: 0;
  display: block; text-decoration: none;
}
.enu-item-media img,
.enu-item-media > span {
  transition: transform 1000ms cubic-bezier(0.16,1,0.3,1) !important;
}
.enu-item:hover .enu-item-media img,
.enu-item:hover .enu-item-media > span > img {
  transform: scale(1.05) !important;
}

.enu-item-main { display: flex; flex-direction: column; min-width: 0; }
.enu-item-top {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
}
.enu-item-brand {
  font-size: 10px; letter-spacing: 0.26em; text-transform: uppercase;
  color: var(--muted); margin-bottom: 7px;
}
.enu-item-name {
  font-family: var(--font-Cormorant-Garamond), Georgia, serif;
  font-weight: 400; font-size: 19px; line-height: 1.1; color: #0A0A0A;
  text-decoration: none; transition: opacity 240ms cubic-bezier(0.25,1,0.5,1);
}
.enu-item-name:hover { opacity: 0.6; }
.enu-item-remove {
  flex: none; background: none; border: 0; color: var(--faint); padding: 2px;
  cursor: pointer; display: flex; transition: color 240ms var(--ease-q);
}
.enu-item-remove:hover { color: var(--error); }

.enu-item-attrs {
  display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 9px;
}
.enu-item-attr {
  font-size: 11px; letter-spacing: 0.04em; color: var(--muted);
  display: flex; align-items: center; gap: 7px;
}
.enu-item-swatch { width: 9px; height: 9px; border: 1px solid var(--hair-c); flex-shrink: 0; }

.enu-item-bottom {
  margin-top: auto; padding-top: 16px;
  display: flex; align-items: center; justify-content: space-between;
}

/* Stepper */
.enu-stepper {
  display: inline-flex; align-items: stretch; border: 1px solid var(--hair-c);
}
.enu-stepper button {
  width: 30px; height: 30px; background: none; border: 0; cursor: pointer;
  color: #0A0A0A; display: grid; place-items: center;
  transition: background 220ms var(--ease-q), color 220ms var(--ease-q);
}
.enu-stepper button:hover:not(:disabled) { background: var(--acc); color: #fff; }
.enu-stepper button:disabled { color: var(--faint); cursor: not-allowed; }
.enu-stepper .enu-qty {
  min-width: 34px; display: grid; place-items: center;
  font-size: 12px; font-variant-numeric: tabular-nums; color: #0A0A0A;
  border-left: 1px solid var(--hair-c); border-right: 1px solid var(--hair-c);
}
.enu-item-price {
  font-family: var(--font-Cormorant-Garamond), Georgia, serif;
  font-size: 19px; font-weight: 400; color: #0A0A0A;
  font-variant-numeric: tabular-nums;
}

/* Suggestion + favourite rows */
.enu-picks { display: flex; flex-direction: column; gap: 10px; padding-top: 18px; }
.enu-picks-title {
  font-size: 10px; letter-spacing: 0.26em; text-transform: uppercase;
  color: var(--muted); margin: 8px 0 4px; font-weight: 400;
}
.enu-pick {
  display: grid; grid-template-columns: 78px 1fr; gap: 12px;
  padding: 12px; border: 1px solid var(--hair-c);
}
.enu-pick-media {
  /* Fills the row's height and reaches into its padding, leaving 6px to the border: a bigger
     photo without a bigger box or a narrower text column. */
  position: relative; display: block; width: 84px; min-height: 96px; margin: -6px 0 -6px -6px;
  align-self: stretch; overflow: hidden; background: var(--panel);
}
.enu-pick-media img { transition: transform 800ms var(--ease); }
.enu-pick:hover .enu-pick-media img { transform: scale(1.05); }
.enu-pick-main { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
.enu-pick-top { display: flex; justify-content: space-between; gap: 12px; width: 100%; }
.enu-pick-name {
  font-family: var(--font-Cormorant-Garamond), Georgia, serif;
  font-size: 17px; line-height: 1.15; color: #0A0A0A; text-decoration: none;
  transition: opacity 240ms var(--ease-q);
}
.enu-pick-name:hover { opacity: 0.6; }
.enu-pick-price { flex: none; font-size: 13px; font-weight: 300; font-variant-numeric: tabular-nums; }
.enu-pick-status, .enu-pick-add {
  margin-top: 10px; font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase;
}
.enu-pick-status { color: var(--muted); }
.enu-pick-add {
  background: none; border: 0; padding: 4px 0; cursor: pointer; color: var(--acc);
  font-family: var(--font-league-spartan), system-ui, sans-serif;
  transition: opacity 240ms var(--ease-q);
}
.enu-pick-add:hover { opacity: 0.65; }
.enu-pick-add:disabled { cursor: wait; opacity: 0.45; }
.enu-pick-choice { animation: enuItemIn 420ms var(--ease) forwards; opacity: 0; transform: translateY(6px); }
.enu-pick-options { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.enu-pick-option {
  min-width: 36px; height: 32px; padding: 0 10px; cursor: pointer;
  background: none; border: 1px solid var(--hair-c); color: #0A0A0A;
  font-family: var(--font-league-spartan), system-ui, sans-serif; font-size: 11px;
  transition: opacity 220ms var(--ease-q);
}
.enu-pick-option:hover:not(:disabled), .enu-pick-option[aria-pressed="true"] {
  background: var(--acc); border-color: var(--acc); color: #fff;
}
.enu-pick-option:disabled { color: var(--faint); text-decoration: line-through; cursor: not-allowed; }
.enu-pick-note { font-size: 11px; color: var(--muted); }
.enu-pick-note:not(:empty) { margin-top: 8px; }
.enu-pick-note a { color: var(--acc); text-decoration: underline; }
.enu-pick a:focus-visible, .enu-pick button:focus-visible {
  outline: 1px solid var(--acc); outline-offset: 2px;
}

/* The picked colour, on suggestions and favourites. */
.enu-picked {
  display: flex; align-items: center; gap: 8px; margin-top: 8px; height: 12px;
  font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; color: #2D2D2D;
}
.enu-picked-swatch { width: 12px; height: 12px; flex: none; border: 1px solid #0A0A0A; }
/* League Spartan sits high in its line: this centres the capitals on the square. */
.enu-picked-name { line-height: 12px; position: relative; top: 1.5px; }

/* Upsell rows with their sizes under the name, in the drawer and on /cart */
.enu-upsell {
  display: flex; flex-direction: column; gap: 16px; padding-top: 32px;
  --acc: #370E4D; --hair-c: #E8E8E8; --muted: #6B6B6B; --faint: #9A9A93; --panel: #F5F5F0;
  --ease: cubic-bezier(0.16, 1, 0.3, 1); --ease-q: cubic-bezier(0.25, 1, 0.5, 1);
  font-family: var(--font-league-spartan), system-ui, sans-serif;
}
.enu-upsell .enu-picks-title { font-size: 13px; color: #2D2D2D; }
/* 14px padding here, so 8px more photo keeps the same 6px to the border. */
.enu-upsell .enu-pick-media { width: 86px; margin: -8px 0 -8px -8px; }
.enu-upsell .enu-pick {
  border-color: #0A0A0A; padding: 14px; transition: border-color 240ms var(--ease-q);
  /* A row that replaces an added one arrives softly. */
  animation: enuPickIn 520ms var(--ease) backwards;
}
@keyframes enuPickIn { from { opacity: 0; transform: translateY(6px); } }
/* The outline turns purple while the row is in use. */
.enu-upsell .enu-pick:focus-within, .enu-upsell .enu-pick:active { border-color: var(--acc); }
.enu-sizes { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.enu-size {
  min-width: 42px; height: 34px; padding: 0 10px; cursor: pointer;
  background: transparent; border: 1px solid var(--hair-c); color: #0A0A0A;
  font-family: var(--font-league-spartan), system-ui, sans-serif; font-size: 11px; letter-spacing: 0.08em;
  transition: background-color 220ms var(--ease-q), border-color 220ms var(--ease-q), color 220ms var(--ease-q);
}
/* The tapped size takes the size sheet's washed beige, a shade deeper so it shows on this beige. */
.enu-size:active:not(:disabled), .enu-size[aria-busy="true"] { background: #E7E6DC; border-color: #CFCEC2; }
.enu-size:disabled { cursor: wait; }
.enu-size[data-sold-out="true"] {
  cursor: not-allowed; color: var(--faint);
  background: linear-gradient(to top right, transparent calc(50% - 0.5px), #D6D6D0 50%, transparent calc(50% + 0.5px));
}
@media (hover: hover) {
  .enu-upsell .enu-pick:hover { border-color: var(--acc); }
  .enu-size:hover:not(:disabled) { background: #EDECE4; border-color: #CFCEC2; }
}
.enu-sizes-hint {
  margin-top: 8px; font-size: 9px; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted);
}

.enu-wish-all { display: flex; justify-content: center; padding-top: 12px; }
.enu-wish-all a {
  color: var(--acc); text-decoration: none; display: inline-flex; align-items: center; gap: 9px;
  font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase;
}

/* Empty state */
.enu-empty {
  height: 100%; display: flex; flex-direction: column; align-items: center;
  justify-content: center; text-align: center; gap: 14px; padding: 40px;
}
.enu-empty .enu-e-mark { color: var(--faint); }
.enu-empty .enu-e-title {
  font-family: var(--font-Cormorant-Garamond), Georgia, serif;
  font-size: 27px; font-weight: 300; color: #0A0A0A;
}
.enu-empty .enu-e-sub {
  font-size: 12px; letter-spacing: 0.1em; color: var(--muted);
  line-height: 1.7; max-width: 240px;
}
.enu-empty .enu-e-cta {
  margin-top: 6px; background: none; border: 0; cursor: pointer; color: var(--acc);
  font-family: var(--font-league-spartan), system-ui, sans-serif;
  font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase;
  display: inline-flex; align-items: center; gap: 9px;
}
.enu-empty .enu-e-ar { transition: transform 360ms var(--ease); display: flex; }
.enu-empty .enu-e-cta:hover .enu-e-ar { transform: translateX(6px); }

/* Summary */
.enu-summary {
  position: relative; flex: none; padding: 22px 30px 26px;
  background: var(--panel); border-top: 1px solid var(--hair-c);
}
.enu-summary::before, .enu-summary::after {
  content: ""; position: absolute; width: 12px; height: 12px;
  pointer-events: none; border: 0 solid var(--faint); opacity: 0.7;
}
.enu-summary::before {
  top: 14px; right: 18px; border-top-width: 1px; border-right-width: 1px;
}
.enu-summary::after {
  bottom: 14px; left: 18px; border-bottom-width: 1px; border-left-width: 1px;
}
.enu-sum-lines { display: flex; flex-direction: column; gap: 9px; margin-bottom: 18px; }
.enu-sum-row { display: flex; align-items: baseline; justify-content: space-between; }
.enu-sum-row .enu-lbl {
  font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted);
}
.enu-sum-row .enu-val { font-size: 13px; color: #0A0A0A; font-variant-numeric: tabular-nums; }
.enu-sum-row .enu-val.free {
  color: var(--ship); letter-spacing: 0.1em; text-transform: uppercase; font-size: 11px;
}
.enu-ship-notes { display: flex; flex-direction: column; gap: 6px; margin: -6px 0 16px; }
.enu-ship-notes p { margin: 0; font-size: 11px; line-height: 1.5; color: var(--muted); }
.enu-sum-total {
  display: flex; align-items: baseline; justify-content: space-between;
  padding-top: 15px; border-top: 1px solid var(--hair-c);
}
.enu-sum-total .enu-lbl {
  font-family: var(--font-Cormorant-Garamond), Georgia, serif; font-size: 22px; font-weight: 400;
}
.enu-sum-total .enu-lbl .enu-n {
  font-family: var(--font-league-spartan), system-ui, sans-serif;
  font-size: 11px; letter-spacing: 0.12em; color: var(--muted); margin-left: 8px;
}
.enu-sum-total .enu-val {
  font-family: var(--font-Cormorant-Garamond), Georgia, serif;
  font-size: 27px; font-weight: 400; font-variant-numeric: tabular-nums; color: #0A0A0A;
}
.enu-sum-vat {
  font-size: 10px; letter-spacing: 0.08em; color: var(--faint);
  margin-top: 4px; text-align: right;
}

/* Checkout CTA — identical treatment to the site "Abonnieren" / "Weiter einkaufen"
   buttons (Subscribe.tsx, checkout/page.tsx): purple fill, Cormorant 18px/0.06em,
   two white hairlines that contract to 70% on hover. Fonts go through the next/font variables
   (not the literal family names), which only resolve where the font is installed locally. */
.enu-checkout {
  width: 100%; margin-top: 18px; position: relative; overflow: hidden;
  background: var(--acc); color: #fff; border: 0; padding: 16px 32px;
  font-family: var(--font-Cormorant-Garamond), Georgia, serif;
  font-size: 18px; font-weight: 400; letter-spacing: 0.06em;
  display: flex; align-items: center; justify-content: center; gap: 12px;
  cursor: pointer; text-decoration: none;
  transition: background 300ms var(--ease-q);
}
.enu-checkout:hover { background: #250838; }
.enu-checkout-line {
  position: absolute; left: 50%; transform: translateX(-50%);
  width: 100%; height: 1px; background: rgba(255,255,255,0.6);
  transition: width 500ms var(--ease); pointer-events: none;
}
.enu-checkout-line.top { top: 14%; }
.enu-checkout-line.bot { bottom: 14%; }
.enu-checkout:hover .enu-checkout-line { width: 70%; }

.enu-continue {
  display: block; width: 100%; margin-top: 14px; text-align: center;
  background: none; border: 0; cursor: pointer; color: var(--muted);
  font-family: var(--font-league-spartan), system-ui, sans-serif;
  font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase;
  padding: 4px; transition: color 240ms var(--ease-q);
}
.enu-continue span { border-bottom: 1px solid transparent; padding-bottom: 2px; transition: border-color 240ms; }
.enu-continue:hover { color: #0A0A0A; }
.enu-continue:hover span { border-color: #0A0A0A; }

.enu-trust {
  display: flex; align-items: center; justify-content: center; gap: 9px;
  margin-top: 16px; color: var(--faint);
}
.enu-trust span {
  font-family: var(--font-league-spartan), system-ui, sans-serif;
  font-size: 9.5px; letter-spacing: 0.2em; text-transform: uppercase;
}

@media (prefers-reduced-motion: reduce) {
  .enu-more, .enu-more svg { animation: none !important; transition: none !important; }
  .enu-item { animation: none !important; opacity: 1 !important; transform: none !important; }
  .enu-pick-choice { animation: none !important; opacity: 1 !important; transform: none !important; }
  .enu-upsell .enu-pick { animation: none !important; }
  .enu-pick-media img { transition: none !important; }
  .enu-pick:hover .enu-pick-media img { transform: none !important; }
}
@media (max-width: 480px) {
  .enu-summary::before, .enu-summary::after { display: none; }

  /* Small screens: prices sit at the product-card size (14px League Spartan light) so a costly
     piece reads as a matter of course, and the remaining type steps down with them. */
  .enu-cart-head { padding: 20px 20px 0; }
  .enu-cart-body { padding: 4px 20px 20px; }
  .enu-summary { padding: 18px 20px 22px; }
  .enu-cart-tab { font-size: 19px; }
  .enu-item { grid-template-columns: 76px 1fr; gap: 14px; padding: 20px 0; }
  .enu-item-media { width: 76px; height: 100px; }
  .enu-item-name { font-size: 16px; }
  .enu-item-price {
    font-family: var(--font-league-spartan), system-ui, sans-serif;
    font-size: 14px; font-weight: 300;
  }
  .enu-empty .enu-e-title { font-size: 22px; }
  .enu-sum-total .enu-lbl { font-size: 18px; }
  .enu-sum-total .enu-val {
    font-family: var(--font-league-spartan), system-ui, sans-serif;
    font-size: 16px; font-weight: 400;
  }
}
`

/* ── SVG Icons ────────────────────────────────────────────────── */
const CloseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
)
const MinusIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M5 12h14" />
  </svg>
)
const PlusIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
)
const TrashIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13h10l1-13" />
  </svg>
)
const LockIcon = ({ width = 13, height = 13 }) => (
  <svg width={width} height={height} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="4" y="10" width="16" height="11" rx="1.5" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
)
const BagIcon = ({ width = 40, height = 40 }) => (
  <svg width={width} height={height} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M6 8h12l-1 12H7L6 8Z" />
    <path d="M9 8a3 3 0 0 1 6 0" />
  </svg>
)
const HeartIcon = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
    <path d="M12 20s-7-4.5-7-9.5A3.5 3.5 0 0 1 12 7a3.5 3.5 0 0 1 7 3.5C19 15.5 12 20 12 20Z" />
  </svg>
)
const ArrowIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 12h15M13 6l6 6-6 6" />
  </svg>
)

/* ── Helpers ──────────────────────────────────────────────────── */
function fmt(euros: number) {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(euros)
}

/* ── CartItem row ─────────────────────────────────────────────── */
interface CartItemData {
  id: string
  name: string
  brand?: string
  image?: string
  price: number
  quantity: number
  size?: string
  color?: { name: string }
  productPath?: string
}

function CartItemRow({ item, removing, onDec, onInc, onRemove }: {
  item: CartItemData
  removing: boolean
  onDec: () => void
  onInc: () => void
  onRemove: () => void
}) {
  const href = item.productPath ?? '#'

  return (
    <div className={`enu-item${removing ? ' removing' : ''}`}>
      <Link href={href} onClick={href !== '#' ? undefined : (e) => e.preventDefault()} className="enu-item-media">
        {item.image ? (
          <Image src={item.image} alt={item.name} fill sizes="92px" className="object-cover" />
        ) : (
          <div className="w-full h-full bg-[#E8E8E8]" />
        )}
      </Link>
      <div className="enu-item-main">
        <div className="enu-item-top">
          <div>
            {item.brand && <div className="enu-item-brand">{item.brand}</div>}
            <Link href={href} onClick={href !== '#' ? undefined : (e) => e.preventDefault()} className="enu-item-name">{item.name}</Link>
          </div>
          <button className="enu-item-remove" onClick={onRemove} aria-label="Entfernen">
            <TrashIcon />
          </button>
        </div>
        <div className="enu-item-attrs">
          {item.color && (
            <span className="enu-item-attr">{item.color.name}</span>
          )}
          {item.size && (
            <span className="enu-item-attr">Größe {item.size}</span>
          )}
        </div>
        <div className="enu-item-bottom">
          <div className="enu-stepper">
            <button onClick={onDec} disabled={item.quantity <= 1} aria-label="Menge verringern">
              <MinusIcon />
            </button>
            <span className="enu-qty">{item.quantity}</span>
            <button onClick={onInc} aria-label="Menge erhöhen">
              <PlusIcon />
            </button>
          </div>
          <div className="enu-item-price">{fmt(item.price * item.quantity)}</div>
        </div>
      </div>
    </div>
  )
}

/* ── Main CartSidebar ─────────────────────────────────────────── */
export default function CartSidebar() {
  const {
    isCartOpen,
    closeCart,
    cartItems,
    itemCount,
    totalPrice,
    updateQuantity,
    removeFromCart,
  } = useCart()

  const [activeTab, setActiveTab] = useState<'cart' | 'wish'>('cart')
  const { items: wishlistItems } = useWishlist()
  const [removingId, setRemovingId] = useState<string | null>(null)

  // Estimate only — the backend prices shipping per brand and confirms it at checkout.
  const { lines: shippingLines, total: shipping } = useShippingEstimate(cartItems)
  const total     = totalPrice + shipping

  const shelf = useCartShelf(isCartOpen && (cartItems.length > 0 || wishlistItems.length > 0))
  const glass = useBottomBarGlass()
  const suggestions = shelf ? pickSuggestions(cartItems, shelf.products, shelf.curation) : []

  // The "more below" arrow over the list, only while there are recommendations to scroll to.
  const bodyRef = useRef<HTMLDivElement>(null)
  const [moreBelow, setMoreBelow] = useState(false)
  const showMore = moreBelow && activeTab === 'cart' && cartItems.length > 0 && suggestions.length > 0

  useEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const update = () => setMoreBelow(hasMoreBelow(body))
    update()
    body.addEventListener('scroll', update, { passive: true })
    // The list grows on its own (suggestions arriving, a size picker opening) and the drawer
    // resizes with the screen.
    const content = new MutationObserver(update)
    content.observe(body, { childList: true, subtree: true })
    const size = new ResizeObserver(update)
    size.observe(body)
    return () => {
      body.removeEventListener('scroll', update)
      content.disconnect()
      size.disconnect()
    }
  }, [])

  function scrollMore() {
    const body = bodyRef.current
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    body?.scrollBy({ top: body.clientHeight * 0.8, behavior: still ? 'auto' : 'smooth' })
  }

  // Counts the openings, so the favourites are matched afresh each time the drawer opens.
  const [visit, setVisit] = useState(0)
  const [wasOpen, setWasOpen] = useState(isCartOpen)
  if (wasOpen !== isCartOpen) {
    setWasOpen(isCartOpen)
    if (isCartOpen) setVisit(visit + 1)
  }

  function handleRemove(id: string) {
    setRemovingId(id)
    setTimeout(() => { removeFromCart(id); setRemovingId(null) }, 420)
  }

  useEffect(() => {
    document.body.style.overflow = isCartOpen ? 'hidden' : 'unset'
    return () => { document.body.style.overflow = 'unset' }
  }, [isCartOpen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeCart() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeCart])

  return (
    <>
      <style>{css}</style>

      {/* Scrim */}
      <div
        onClick={closeCart}
        aria-hidden
        style={{
          position: 'fixed', inset: 0, zIndex: 9998,
          background: 'rgba(10,8,14,0.34)',
          opacity: isCartOpen ? 1 : 0,
          pointerEvents: isCartOpen ? 'auto' : 'none',
          transition: 'opacity 600ms cubic-bezier(0.16,1,0.3,1)',
        }}
      />

      {/* Drawer */}
      <aside
        className={`enu-cart ${glass}${isCartOpen ? ' is-open' : ''}`}
        aria-label="Warenkorb"
        // Closed drawers stay in the DOM off-screen; inert keeps their controls out of the Tab order.
        inert={!isCartOpen}
      >
        {/* ── Header ── */}
        <div className="enu-cart-head">
          <div className="enu-cart-head-top">
            <div className="enu-cart-tabs" role="tablist">
              <button
                className="enu-cart-tab"
                role="tab"
                aria-selected={activeTab === 'cart'}
                onClick={() => setActiveTab('cart')}
              >
                Warenkorb<span className="enu-tab-n">{itemCount}</span>
              </button>
              <button
                className="enu-cart-tab"
                role="tab"
                aria-selected={activeTab === 'wish'}
                onClick={() => setActiveTab('wish')}
              >
                Wunschliste<span className="enu-tab-n">{wishlistItems.length}</span>
              </button>
            </div>
            <button className="enu-cart-close" onClick={closeCart} aria-label="Schließen">
              <CloseIcon />
            </button>
          </div>
        </div>

        {/* Free-shipping bar — re-enable once per-product shipping is configured */}

        {/* ── Body ── */}
        <div className="enu-cart-scroll">
        <div className="enu-cart-body" ref={bodyRef}>
          {activeTab === 'cart' ? (
            cartItems.length > 0 ? (
              <>
                {/* Own wrapper: the cart lines' staggered entrance counts siblings. */}
                <div>
                  {cartItems.map((item) => (
                    <CartItemRow
                      key={item.id}
                      item={item}
                      removing={removingId === item.id}
                      onDec={() => updateQuantity(item.id, item.quantity - 1)}
                      onInc={() => updateQuantity(item.id, item.quantity + 1)}
                      onRemove={() => handleRemove(item.id)}
                    />
                  ))}
                </div>
                {suggestions.length > 0 && (
                  <section className="enu-upsell" aria-label="Empfohlen für dich">
                    <h3 className="enu-picks-title">Empfohlen für dich</h3>
                    {suggestions.map((p) => (
                      <CartProductRow
                        key={p.id}
                        image={p.images[0] ?? ''}
                        brand={p.brandName}
                        name={p.name}
                        price={fmt(p.price)}
                        href={`/bekleidung/${generateSlug(p.brandName)}/${p.slug}`}
                        product={p}
                        onNavigate={closeCart}
                        upsell
                      />
                    ))}
                  </section>
                )}
              </>
            ) : (
              <div className="enu-empty">
                <div className="enu-e-mark"><BagIcon /></div>
                <div className="enu-e-title">Dein Warenkorb ist leer</div>
                <div className="enu-e-sub">Entdecke kuratierte Designer- und Streetwear-Stücke.</div>
                <button className="enu-e-cta" onClick={closeCart}>
                  Weiter einkaufen <span className="enu-e-ar"><ArrowIcon /></span>
                </button>
              </div>
            )
          ) : wishlistItems.length > 0 ? (
            <div className="enu-picks">
              <WishFavourites
                key={visit}
                favourites={wishlistItems}
                products={shelf?.products ?? []}
                formatPrice={fmt}
                onNavigate={closeCart}
              />
              <div className="enu-wish-all">
                <Link href="/saved-lists" onClick={closeCart}>
                  Wunschliste ansehen <ArrowIcon />
                </Link>
              </div>
            </div>
          ) : (
            <div className="enu-empty">
              <div className="enu-e-mark"><HeartIcon /></div>
              <div className="enu-e-title">Noch nichts gemerkt</div>
              <div className="enu-e-sub">Tippe auf das Herz, um Lieblingsstücke hier zu sammeln.</div>
            </div>
          )}
        </div>
        <button
          type="button"
          className="enu-more"
          data-show={showMore}
          onClick={scrollMore}
          aria-label="Weitere Empfehlungen anzeigen"
        >
          {/* The chevron of the product page's "Produktdetails" rows. */}
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 6l5 5 5-5" />
          </svg>
        </button>
        </div>

        {/* ── Summary footer ── */}
        {activeTab === 'cart' && cartItems.length > 0 && (
          <div className="enu-summary">
            <div className="enu-sum-lines">
              <div className="enu-sum-row">
                <span className="enu-lbl">Zwischensumme</span>
                <span className="enu-val">{fmt(totalPrice)}</span>
              </div>
              <div className="enu-sum-row">
                <span className="enu-lbl">Versand (geschätzt)</span>
                <span className="enu-val">{fmt(shipping)}</span>
              </div>
            </div>
            <BrandShippingNotes lines={shippingLines} className="enu-ship-notes" />
            <div className="enu-sum-total">
              <span className="enu-lbl">
                Gesamt
                <span className="enu-n">{itemCount} {itemCount === 1 ? 'Artikel' : 'Artikel'}</span>
              </span>
              <span className="enu-val">{fmt(total)}</span>
            </div>
            <div className="enu-sum-vat">inkl. MwSt.</div>
            <WarrantyNotice variant="cart" />

            <Link href="/checkout" onClick={closeCart} className="enu-checkout">
              <span className="enu-checkout-line top" />
              <span style={{ position: 'relative', zIndex: 10 }}>Sicher zur Kasse</span>
              <span className="enu-checkout-line bot" />
            </Link>
            <p className="enu-sum-vat" style={{ textAlign: 'center', marginTop: 8 }}>Für die Bestellung ist ein Konto nötig</p>

            <Link href="/cart" onClick={closeCart} className="enu-continue" style={{ textDecoration: 'none' }}>
              <span>Warenkorb anzeigen</span>
            </Link>

            <div className="enu-trust">
              <LockIcon width={11} height={11} />
              <span>SSL-verschlüsselt · Käuferschutz</span>
            </div>
          </div>
        )}

        {/* Corner bracket — top-right */}
        <span
          className="absolute pointer-events-none"
          style={{
            top: 16, right: 16, width: 14, height: 14,
            borderTop: '1px solid rgba(10,10,10,0.3)',
            borderRight: '1px solid rgba(10,10,10,0.3)',
          }}
        />
        {/* Corner bracket — bottom-left */}
        <span
          className="absolute pointer-events-none"
          style={{
            bottom: 16, left: 16, width: 14, height: 14,
            borderBottom: '1px solid rgba(10,10,10,0.3)',
            borderLeft: '1px solid rgba(10,10,10,0.3)',
          }}
        />
      </aside>
    </>
  )
}
