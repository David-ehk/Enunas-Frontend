/** The seller, as the imprint names it. Used by the legal texts. */
export const SELLER = {
  name: 'David Emmanuel Hod Konan',
  company: 'Einzelunternehmen „Enunas“',
  street: 'Appenzellerstr. 113',
  city: '81475 München',
  phone: '+49 176 40484134',
  email: 'info@enunas.com',
} as const

export const SELLER_ADDRESS = `${SELLER.name}, ${SELLER.company}, ${SELLER.street}, ${SELLER.city}`

/** Paths of the legal pages that other pages link to. */
export const LEGAL_LINKS = {
  terms: '/agbs',
  privacy: '/datenschutzerklaerung',
  withdraw: '/widerruf',
  withdrawalInstruction: '/widerrufsbelehrung',
  withdrawalForm: '/widerrufsformular',
} as const
