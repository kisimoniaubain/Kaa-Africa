import { LandlordDashboard } from './LandlordDashboard'
import { currentUser } from '../lib/session'

export function PropertyOwnerDashboard() {
  return <LandlordDashboard user={currentUser()} />
}
