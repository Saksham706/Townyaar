import { ShoppingBag, Bike, Store, Building2, Shield } from 'lucide-react';
import { PortalAuthForm } from '../../components/PortalAuthForm';

export function CustomerAuthPage() {
  return (
    <PortalAuthForm
      portalRole="customer"
      badgeText="Customer Account"
      title="Customer Sign In & Sign Up"
      subtitle="Order groceries, food & local essentials across your town"
      allowSignUp={true}
      icon={ShoppingBag}
    />
  );
}

export function DeliveryPartnerAuthPage() {
  return (
    <PortalAuthForm
      portalRole="delivery_partner"
      badgeText="Delivery Partner"
      title="Delivery Partner Sign In & Sign Up"
      subtitle="Deliver local orders, verify OTPs & track your daily earnings"
      allowSignUp={true}
      icon={Bike}
    />
  );
}

export function StoreOwnerAuthPage() {
  return (
    <PortalAuthForm
      portalRole="store_owner"
      badgeText="Store Owner Portal"
      title="Store Owner Sign In & Sign Up"
      subtitle="Register your shop directly or sign in to manage orders & inventory"
      allowSignUp={true}
      icon={Store}
    />
  );
}

export function AdminAuthPage() {
  return (
    <PortalAuthForm
      portalRole="city_manager"
      badgeText="City Admin Portal"
      title="Admin Sign In"
      subtitle="Sign in to manage city dispatch, rider cash deposits & store approvals"
      allowSignUp={false}
      icon={Building2}
    />
  );
}

export function SuperAdminAuthPage() {
  return (
    <PortalAuthForm
      portalRole="super_admin"
      badgeText="Super Admin Portal"
      title="Super Admin Sign In"
      subtitle="Platform-wide cities, Master Catalog, settlements & role governance"
      allowSignUp={false}
      icon={Shield}
    />
  );
}
