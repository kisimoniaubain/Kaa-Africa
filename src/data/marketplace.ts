export type Listing = {
  id: string
  title: string
  area: string
  rent: number
  deposit: number
  type: string
  image: string
  verified: string
}

export const listings: Listing[] = [
  { id: 'westlands-a4', title: 'The Canopy', area: 'Westlands, Nairobi', rent: 85000, deposit: 85000, type: '2 Bedroom', image: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=85', verified: 'Verified 2h ago' },
  { id: 'kilimani-c12', title: 'Maya Residences', area: 'Kilimani, Nairobi', rent: 62000, deposit: 62000, type: '1 Bedroom', image: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=85', verified: 'Verified today' },
  { id: 'mombasa-o3', title: 'Ocean Palm House', area: 'Nyali, Mombasa', rent: 48000, deposit: 48000, type: 'Studio', image: 'https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?auto=format&fit=crop&w=900&q=85', verified: 'Verified yesterday' },
  { id: 'karen-b7', title: 'The Grove', area: 'Karen, Nairobi', rent: 120000, deposit: 120000, type: '3 Bedroom', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=85', verified: 'Verified 4h ago' },
]

export function money(value: number) {
  return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(value)
}
