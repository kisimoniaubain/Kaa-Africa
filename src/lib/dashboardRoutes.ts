import type { HomeloRole } from './session'

export function dashboardPathForRole(role: HomeloRole) {
  switch (role) {
    case 'TENANT':
      return '/seeker/dashboard'
    case 'LANDLORD':
      return '/owner/dashboard'
    case 'PROPERTY_SELLER':
      return '/seller/dashboard'
    case 'LAND_SELLER':
      return '/seller-dashboard'
    case 'REAL_ESTATE_AGENT':
      return '/agent/dashboard'
    case 'REAL_ESTATE_AGENCY':
      return '/agency/dashboard'
    case 'ADMIN':
      return '/admin/dashboard'
  }
}

export function dashboardLabelForRole(role: HomeloRole) {
  switch (role) {
    case 'TENANT':
      return 'Seeker dashboard'
    case 'LANDLORD':
      return 'Owner dashboard'
    case 'PROPERTY_SELLER':
      return 'Seller dashboard'
    case 'LAND_SELLER':
      return 'Land seller dashboard'
    case 'REAL_ESTATE_AGENT':
      return 'Agent dashboard'
    case 'REAL_ESTATE_AGENCY':
      return 'Agency dashboard'
    case 'ADMIN':
      return 'Admin dashboard'
  }
}
