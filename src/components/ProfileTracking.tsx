import {
  Bell,
  Camera,
  CheckCircle2,
  Coins,
  Headphones,
  Heart,
  Lock,
  MessageCircle,
  PackageCheck,
  Search,
  ShoppingBag,
  Truck,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { STORE_WHATSAPP_NUMBER } from '../data/seed';
import type { AppNotification, Order, OrderPiiPayload, Product, UserProfile } from '../types';
import {
  DELIVERY_STEPS,
  calculateProfileCompletion,
  formatCoins,
  formatCurrencyINR,
  getDeliveryStepIndex,
} from '../utils/commerce';
import { decryptPayload } from '../utils/crypto';

interface ProfileTrackingProps {
  userDisplayName: string | null;
  userEmail: string | null;
  verifiedPhone: string | null;
  userProfile: UserProfile;
  onUpdateUserProfile: (patch: Partial<UserProfile>) => void;
  onClaimDailyCoins: () => { claimed: boolean; message: string };
  wishlistProducts: Product[];
  onMoveWishlistToCart: (product: Product) => void;
  onRemoveFromWishlist: (productId: string) => void;
  orders: Order[];
  notifications: AppNotification[];
  encryptionKey: string;
  pushPermission: NotificationPermission | 'unsupported';
  onEnablePush: () => void;
  onMarkNotificationRead: (id: string) => void;
  onOpenAuth: () => void;
  onOpenSupportForOrder: (orderNumber: string) => void;
  onShopCatalog: () => void;
}

export function ProfileTracking({
  userDisplayName,
  userEmail,
  verifiedPhone,
  userProfile,
  onUpdateUserProfile,
  onClaimDailyCoins,
  wishlistProducts,
  onMoveWishlistToCart,
  onRemoveFromWishlist,
  orders,
  notifications,
  encryptionKey,
  pushPermission,
  onEnablePush,
  onMarkNotificationRead,
  onOpenAuth,
  onOpenSupportForOrder,
  onShopCatalog,
}: ProfileTrackingProps) {
  const [decryptedOrders, setDecryptedOrders] = useState<Record<string, OrderPiiPayload>>({});
  const [orderQuery, setOrderQuery] = useState('');
  const [orderTab, setOrderTab] = useState<'all' | 'confirmed' | 'transit' | 'delivered'>('all');

  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState(userProfile.fullName || userDisplayName || '');
  const [phoneDraft, setPhoneDraft] = useState(userProfile.phone || verifiedPhone || '');
  const [dailyClaimNote, setDailyClaimNote] = useState('');

  const completion = calculateProfileCompletion({
    ...userProfile,
    fullName: userProfile.fullName || userDisplayName || '',
    phone: userProfile.phone || verifiedPhone || '',
  });

  const visibleOrders = orders.filter((order) => {
    if (orderTab === 'confirmed' && order.deliveryStatus !== 'Order Placed') return false;
    if (
      orderTab === 'transit' &&
      order.deliveryStatus !== 'Packed' &&
      order.deliveryStatus !== 'Shipped' &&
      order.deliveryStatus !== 'Out for Delivery'
    ) {
      return false;
    }
    if (orderTab === 'delivered' && order.deliveryStatus !== 'Delivered') return false;
    if (orderQuery.trim()) {
      const q = orderQuery.trim().toLowerCase();
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.itemsSummary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateUserProfile({ avatarDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDecryptOrderPii = async (order: Order) => {
    if (decryptedOrders[order.id]) {
      setDecryptedOrders((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      return;
    }

    if (!order.encryptedPii) {
      setDecryptedOrders((prev) => ({
        ...prev,
        [order.id]: {
          fullName: userDisplayName || 'Customer',
          phone: verifiedPhone || 'Not provided',
          address: 'Digital Order / Address Not Recorded',
          postalCode: '—',
          paymentInstrumentMask: order.paymentMethod,
        },
      }));
      return;
    }

    try {
      const payload = await decryptPayload<OrderPiiPayload>(order.encryptedPii, encryptionKey);
      setDecryptedOrders((prev) => ({ ...prev, [order.id]: payload }));
    } catch {
      // ignore mismatch
    }
  };

  return (
    <section aria-labelledby="tracking-heading" className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#2874f0]">
            My Profile, Oops Coins, Wishlist &amp; Live Tracking
          </p>
          <h1
            id="tracking-heading"
            className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white"
          >
            My Account &amp; Orders
          </h1>
        </div>

        <button
          type="button"
          onClick={onEnablePush}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          <Bell className="h-4 w-4 text-[#2874f0]" aria-hidden="true" />
          {pushPermission === 'granted' ? 'Push Alerts Active' : 'Enable Push Alerts'}
        </button>
      </div>

      {/* Circular Avatar, Profile Completion % Bar & Oops Coins Card */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              {userProfile.avatarDataUrl ? (
                <img
                  src={userProfile.avatarDataUrl}
                  alt="Profile avatar"
                  className="h-16 w-16 rounded-full object-cover ring-2 ring-[#2874f0]"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-[#2874f0] ring-2 ring-blue-200 dark:bg-blue-950">
                  <UserCheck className="h-7 w-7" />
                </div>
              )}
              <label
                title="Upload profile photo"
                className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#2874f0] text-white shadow-sm hover:bg-blue-700"
              >
                <Camera className="h-3.5 w-3.5" />
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="sr-only" />
              </label>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-lg font-extrabold text-slate-900 dark:text-white">
                  {userDisplayName || userProfile.fullName || 'KartoOps Shopper'}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingProfile((e) => !e)}
                  className="text-xs font-bold text-[#2874f0] hover:underline"
                >
                  {editingProfile ? 'Cancel' : 'Edit Profile'}
                </button>
              </div>
              <p className="truncate text-xs text-slate-500">
                {userEmail || verifiedPhone || userProfile.phone || 'Sign in to sync permanently'}
              </p>

              {/* Profile Completion % Bar */}
              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-600 dark:text-slate-300">
                    Profile Completion: {completion.percentage}%
                  </span>
                  {completion.missingFields.length > 0 && (
                    <span className="text-amber-700">
                      Add {completion.missingFields[0]}
                    </span>
                  )}
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-[#2874f0] transition-all duration-300"
                    style={{ width: `${completion.percentage}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {editingProfile && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateUserProfile({
                  fullName: nameDraft.trim(),
                  phone: phoneDraft.trim(),
                });
                setEditingProfile(false);
              }}
              className="mt-4 grid gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800"
            >
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Full Name"
                className="h-9 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="tel"
                value={phoneDraft}
                onChange={(e) => setPhoneDraft(e.target.value)}
                placeholder="10-digit Mobile"
                className="h-9 rounded-lg border border-slate-300 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="sm:col-span-2 h-9 rounded-lg bg-[#2874f0] text-xs font-bold text-white"
              >
                Save Profile Details
              </button>
            </form>
          )}

          {/* KartoOps Coins Wallet & Daily +0.50 Claim */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                <Coins className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {formatCoins(userProfile.oopsCoins)} KartoOps Coins (= ₹{formatCoins(userProfile.oopsCoins)})
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Earn +10 Coins on every order · Claim +0.50 Daily Reward
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = onClaimDailyCoins();
                setDailyClaimNote(res.message);
              }}
              className="rounded-lg bg-[#ff9f00] px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-xs hover:bg-[#f39300]"
            >
              Claim Daily +0.50 KartoOps Coin
            </button>
          </div>
          {dailyClaimNote && (
            <p className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {dailyClaimNote}
            </p>
          )}

          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-4 w-full min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 dark:bg-[#2874f0]"
          >
            {userEmail || verifiedPhone ? 'Manage Account & Admin Kiosk' : 'Sign Up / Sign In'}
          </button>
        </div>

        {/* Live Push Notification Feed */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Order &amp; Security Alerts
            </h2>
            <span className="font-mono text-xs font-bold text-[#2874f0]">
              {notifications.filter((n) => !n.read).length} unread
            </span>
          </div>

          <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {notifications.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">No push notifications yet.</p>
            ) : (
              notifications.slice(0, 5).map((notif) => (
                <div key={notif.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-xs font-bold text-slate-900 dark:text-white">
                      {notif.category} · {notif.title}
                    </p>
                    <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-400">
                      {notif.message}
                    </p>
                  </div>
                  {!notif.read && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(notif.id)}
                      className="text-xs font-bold text-[#2874f0] hover:underline whitespace-nowrap shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Saved Wishlist Grid with Move to Cart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
            <Heart className="h-4 w-4 fill-rose-600 text-rose-600" />
            My Wishlist ({wishlistProducts.length})
          </h2>
        </div>
        {wishlistProducts.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Tap the heart icon on any product to save it here for quick Move to Cart.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {wishlistProducts.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white line-clamp-1">{item.name}</p>
                  <p className="mt-0.5 font-mono font-extrabold text-[#2874f0]">
                    {formatCurrencyINR(item.price)}
                  </p>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onMoveWishlistToCart(item)}
                    className="flex-1 rounded-lg bg-[#ff9f00] py-1.5 text-[11px] font-extrabold text-slate-950"
                  >
                    Move to Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFromWishlist(item.id)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-500"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* My Orders with Visual Stepper + WhatsApp Help */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Track Your Order ({orders.length})
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search my orders"
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="Order # or product..."
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs sm:w-56 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'confirmed', label: 'Confirmed' },
                { id: 'transit', label: 'In Transit' },
                { id: 'delivered', label: 'Delivered' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOrderTab(t.id as typeof orderTab)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                    orderTab === t.id
                      ? 'bg-[#2874f0] text-white'
                      : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {visibleOrders.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {orders.length === 0 ? 'No orders placed yet' : 'No orders match your filter'}
            </p>
            <button
              type="button"
              onClick={onShopCatalog}
              className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#2874f0] px-4 text-xs font-bold text-white"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              Browse Storefront
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleOrders.map((order) => {
              const stepIdx = getDeliveryStepIndex(order.deliveryStatus);
              const revealedPii = decryptedOrders[order.id];

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                          {order.orderNumber}
                        </span>
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {order.deliveryStatus === 'Order Placed'
                            ? 'Order Confirmed'
                            : order.deliveryStatus}
                        </span>
                        <span className="text-xs text-slate-500">
                          {order.paymentMethod} · {order.paymentStatus}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-sm font-medium text-slate-700 dark:text-slate-300">
                        {order.itemsSummary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="mr-1 text-right">
                        <p className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                          {formatCurrencyINR(order.totalAmount)}
                        </p>
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {order.etaLabel}
                        </p>
                      </div>
                      <a
                        href={`https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                          `Hi KartoOps Support! Help regarding Order ${order.orderNumber} (${order.itemsSummary})`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp Help
                      </a>
                      <button
                        type="button"
                        onClick={() => onOpenSupportForOrder(order.orderNumber)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 whitespace-nowrap"
                      >
                        <Headphones className="h-3.5 w-3.5" />
                        Return / Issue
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecryptOrderPii(order)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 whitespace-nowrap"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        {revealedPii ? 'Hide Address' : 'Address'}
                      </button>
                    </div>
                  </div>

                  {revealedPii && (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                      <span className="font-bold">{revealedPii.fullName}</span> ·{' '}
                      <span className="font-mono">{revealedPii.phone}</span> · {revealedPii.address} (
                      {revealedPii.postalCode})
                    </div>
                  )}

                  {/* 5-Stage Visual Delivery Stepper */}
                  <div className="mt-5 grid grid-cols-5 gap-1.5 sm:gap-2">
                    {DELIVERY_STEPS.map((stage, idx) => {
                      const completed = idx <= stepIdx;
                      const current = idx === stepIdx;
                      return (
                        <div key={stage} className="min-w-0 flex flex-col">
                          <div className="flex items-center gap-1.5">
                            {completed ? (
                              stage === 'Delivered' ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                              ) : stage === 'Out for Delivery' ? (
                                <Truck className="h-4 w-4 shrink-0 text-[#2874f0]" />
                              ) : (
                                <PackageCheck className="h-4 w-4 shrink-0 text-[#2874f0]" />
                              )
                            ) : (
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                              </span>
                            )}
                            <span
                              className={`h-0.5 flex-1 ${
                                idx < stepIdx
                                  ? 'bg-[#2874f0]'
                                  : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                          </div>
                          <span
                            className={`mt-2 break-words text-[10px] sm:text-[11px] leading-tight ${
                              current
                                ? 'font-extrabold text-[#2874f0]'
                                : completed
                                  ? 'font-semibold text-slate-800 dark:text-slate-200'
                                  : 'text-slate-400'
                            }`}
                          >
                            {stage}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
