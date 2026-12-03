import React from 'react';
import {
  Coins,
  Fuel,
  Heart,
  Package,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import { getShopItemsForType } from '../game/landingAndEconomyMath';
import type { HudSnapshot } from '../game/types';

interface ShopModalProps {
  hud: HudSnapshot;
  onBuy: (itemId: string) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  hud,
  onBuy,
  onClose,
}) => {
  if (hud.gameplayPhase !== 'shopping' || !hud.activeShop) return null;

  const items = getShopItemsForType(hud.activeShop.type);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/78"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shop-modal-title"
      data-testid="shop-modal"
    >
      <div className="w-full max-w-2xl bg-[#0d1624] border border-amber-400/45 shadow-2xl text-slate-100 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/70 bg-slate-900/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
              {hud.activeShop.type === 'fuel' ? (
                <Fuel className="w-5 h-5" />
              ) : hud.activeShop.type === 'service' ? (
                <Wrench className="w-5 h-5" />
              ) : (
                <ShoppingBag className="w-5 h-5" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-mono-hud uppercase tracking-widest text-amber-300">
                Keeper: {hud.activeShop.keeperName}
              </p>
              <h2
                id="shop-modal-title"
                className="font-display text-2xl font-bold uppercase tracking-tight"
              >
                {hud.activeShop.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-testid="shop-close-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            aria-label="Exit shop"
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Exit [E / Esc]</span>
          </button>
        </div>

        {/* Live Credits & Aircraft Status */}
        <div className="grid grid-cols-4 gap-3 px-6 py-3 bg-slate-900/50 border-b border-slate-700/60 font-mono-hud text-xs">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400 uppercase">Credits</div>
              <div
                className="text-base font-bold text-amber-300"
                data-testid="shop-credits"
              >
                {hud.credits} CR
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Fuel className="w-4 h-4 text-sky-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400 uppercase">Fuel</div>
              <div className="text-base font-bold text-sky-300" data-testid="shop-fuel">
                {hud.fuel.level}%
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400 uppercase">Hull / HP</div>
              <div className="text-base font-bold text-emerald-300" data-testid="shop-health">
                {hud.health}%
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] text-slate-400 uppercase">Vulcan Ammo</div>
            <div className="text-base font-bold text-slate-100">
              {hud.weapon.ammo}/{hud.weapon.maxAmmo}
            </div>
          </div>
        </div>

        {/* Purchase Confirmation Banner */}
        {hud.purchaseMessage && (
          <div
            data-testid="shop-purchase-msg"
            className="mx-6 mt-4 px-3.5 py-2 bg-emerald-950/80 border border-emerald-400/50 text-emerald-200 text-xs font-mono-hud"
          >
            {hud.purchaseMessage}
          </div>
        )}

        {/* Product List & Inventory */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-5 max-h-[60vh] overflow-y-auto">
          <div className="md:col-span-2 space-y-2.5">
            <div className="text-[11px] font-mono-hud uppercase tracking-wider text-slate-400">
              Available Products &amp; Services
            </div>
            {items.map((item) => {
              const affordable = hud.credits >= item.price;
              return (
                <div
                  key={item.id}
                  className="bg-slate-900/85 border border-slate-700/60 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-sm text-white">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {item.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-hud text-sm font-bold text-amber-300">
                      {item.price} CR
                    </span>
                    <button
                      type="button"
                      data-testid={`buy-${item.id}`}
                      disabled={!affordable}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onBuy(item.id);
                      }}
                      className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-mono-hud text-xs font-bold uppercase cursor-pointer disabled:cursor-not-allowed"
                    >
                      Buy
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-slate-900/70 border border-slate-700/60 p-4 flex flex-col">
            <div className="flex items-center gap-1.5 text-[11px] font-mono-hud uppercase tracking-wider text-slate-300 mb-3">
              <Package className="w-3.5 h-3.5 text-sky-300" />
              <span>Inventory ({hud.inventory.reduce((s, i) => s + i.quantity, 0)})</span>
            </div>
            {hud.inventory.length === 0 ? (
              <p className="text-xs text-slate-400 font-mono-hud leading-relaxed">
                No items purchased yet. Select snacks, fuel, or aircraft service items.
              </p>
            ) : (
              <ul className="space-y-2 text-xs font-mono-hud" data-testid="shop-inventory">
                {hud.inventory.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between border-b border-slate-800 pb-1.5 text-slate-200"
                  >
                    <span className="truncate pr-2">{entry.name}</span>
                    <span className="text-amber-300 font-bold">x{entry.quantity}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
