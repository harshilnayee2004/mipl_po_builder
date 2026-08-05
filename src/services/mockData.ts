import type { PurchaseOrder, Vendor, Product, Reminder, ActivityLog, CompanySettings } from '../types';

export const defaultCompanySettings: CompanySettings = {
  companyName: 'MAHARSHI INDUSTRIES PVT. LTD.',
  tagline: 'Solutions for a Smarter World',
  addressLine1: '506, 5th Floor, Aarya Epoch, Opp. Passport Seva Kendra - 2,',
  addressLine2: 'Vijay Cross Road, Navrangpura',
  city: 'Ahmedabad',
  state: 'Gujarat',
  pincode: '380 009',
  phone: '+91-079-27495348, 27470712, 27470713',
  fax: '079-27470714',
  email: 'info@miplsolns.com',
  website: 'www.miplsolns.com',
  cinNo: 'U31501GJ2014PTC078341',
  gstin: '24AAJCM0488L1Z4',
  panNo: 'AAJCM0488L',
  isoCertText: 'ISO 9001 BUREAU VERITAS Certification',
  managingDirectorName: 'MAHARSHI INDUSTRIES PVT. LTD.',
  jurisdictionCity: 'Ahmedabad',
  defaultTerms: [
    'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.',
    'Material damaged in transit will be returned at vendor cost.',
    'Quality inspection certificate required prior to dispatch.'
  ]
};

export const initialVendors: Vendor[] = [
  {
    id: 'v-1',
    name: 'INGENIUM DRIVES',
    code: 'VEND-ING-01',
    contactPerson: 'Mr. Rajesh Kumar',
    email: 'ingeniumgbs@gmail.com',
    phone: '7770048249',
    address: 'PAP J 10/02, Opp. Sharp auto, MIDC Bhosari, Pune, Maharashtra. 411026',
    gstin: '27FSQPK8765M1ZI',
    pan: 'FSQPK8765M',
    state: 'Maharashtra',
    stateCode: '27',
    category: 'Motors & Actuators',
    status: 'Active',
    totalOrders: 14,
    totalSpent: 2840000,
    rating: 4.9
  },
  {
    id: 'v-2',
    name: 'Apex Robotics Systems',
    code: 'VEND-APX-02',
    contactPerson: 'Siddharth Mehta',
    email: 'sales@apexrobotics.co.in',
    phone: '+91 98250 11234',
    address: 'Plot 42, GIDC Industrial Estate, Makarpura, Vadodara, Gujarat 390010',
    gstin: '24AAACR8890P1Z1',
    pan: 'AAACR8890P',
    state: 'Gujarat',
    stateCode: '24',
    category: 'Automation & Controllers',
    status: 'Active',
    totalOrders: 8,
    totalSpent: 1450000,
    rating: 4.7
  },
  {
    id: 'v-3',
    name: 'Precision CNC Machining',
    code: 'VEND-PCM-03',
    contactPerson: 'Anil Deshmukh',
    email: 'info@precisioncnc.in',
    phone: '+91 99221 44556',
    address: '110 Electronic Zone, Phase II, Peenya Industrial Area, Bengaluru, Karnataka 560058',
    gstin: '29ABCDE1234F1Z5',
    pan: 'ABCDE1234F',
    state: 'Karnataka',
    stateCode: '29',
    category: 'Custom Fabrication',
    status: 'Active',
    totalOrders: 19,
    totalSpent: 3900000,
    rating: 4.8
  },
  {
    id: 'v-4',
    name: 'NexGen Fasteners & Hardware',
    code: 'VEND-NXG-04',
    contactPerson: 'Priya Sharma',
    email: 'orders@nexgenfasteners.com',
    phone: '+91 88001 22334',
    address: 'B-14 Sector 63, Noida, Uttar Pradesh 201301',
    gstin: '09AAAFN5544K1Z9',
    pan: 'AAAFN5544K',
    state: 'Uttar Pradesh',
    stateCode: '09',
    category: 'Hardware & Supplies',
    status: 'Inactive',
    totalOrders: 3,
    totalSpent: 185000,
    rating: 4.1
  }
];

export const initialProducts: Product[] = [
  {
    id: 'p-1',
    code: 'S65_P216_6374',
    name: 'Sensored BLDC Geared Motor 210 RPM',
    description: 'S65_P216_6374 (210 rpm, 110Nm Torque, Planetary sensored BLDC geared Motor)',
    unit: 'Pcs',
    standardRate: 95800,
    taxPercent: 18,
    category: 'BLDC Motors'
  },
  {
    id: 'p-2',
    code: 'S44_P385_4260',
    name: 'Sensored BLDC Geared Motor 80Nm',
    description: 'S44_P385_4260 (210 rpm, 80Nm Torque, Planetary sensored BLDC geared Motor)',
    unit: 'Pcs',
    standardRate: 37500,
    taxPercent: 18,
    category: 'BLDC Motors'
  },
  {
    id: 'p-3',
    code: 'SHIP_LOGISTICS',
    name: 'Heavy Logistics & Shipping',
    description: 'Insured freight and insured transport charges',
    unit: 'Lot',
    standardRate: 120,
    taxPercent: 18,
    category: 'Logistics'
  },
  {
    id: 'p-4',
    code: 'PLC_FX5U_64MT',
    name: 'Mitsubishi FX5U Compact PLC Module',
    description: 'FX5U-64MT/ES High Speed Counter & Motion Controller',
    unit: 'Set',
    standardRate: 48500,
    taxPercent: 18,
    category: 'Controllers'
  },
  {
    id: 'p-5',
    code: 'ALU_EXTR_8080',
    name: 'Anodized Aluminum Profile 80x80mm',
    description: 'Heavy duty t-slot extrusion, 3 meter length',
    unit: 'Mtrs',
    standardRate: 3200,
    taxPercent: 18,
    category: 'Structural'
  }
];

export const initialPurchaseOrders: PurchaseOrder[] = [
  {
    id: 'po-101',
    poNumber: 'MIPL/PO/2025-26/MINIROV/002',
    poDate: '2026-01-30',
    dateOfSupply: '2026-02-24',
    reverseCharge: 'N',
    state: 'Gujarat',
    stateCode: '24',
    panNo: 'AAJCM0488L',
    currency: 'INR',

    vendorId: 'v-1',
    vendorName: 'INGENIUM DRIVES',
    contactPerson: 'Mr. Rajesh Kumar',
    vendorPhone: '7770048249',
    vendorEmail: 'ingeniumgbs@gmail.com',
    vendorAddress: 'PAP J 10/02, Opp. Sharp auto, MIDC Bhosari, Pune, Maharashtra. 411026',
    vendorGstNo: '27FSQPK8765M1ZI',
    vendorState: 'Maharashtra',

    deliveryAddress: '506, 5th Floor, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009',
    billingAddress: '506, 5th Floor, Aarya Epoch, Opp. Passport Seva Kendra - 2, Vijay Cross Road, Navrangpura, Ahmedabad- 380 009. Gujarat',

    items: [
      {
        id: 'item-1',
        srNo: 1,
        description: 'S65_P216_6374 (210 rpm, 110Nm Torque, Planetary sensored BLDC geared Motor)',
        qty: 2,
        unit: 'Pcs',
        rate: 95800,
        taxPercent: 18,
        total: 191600
      },
      {
        id: 'item-2',
        srNo: 2,
        description: 'S44_P385_4260 (210 rpm, 80Nm Torque, Planetary sensored BLDC geared Motor)',
        qty: 5,
        unit: 'Pcs',
        rate: 37500,
        taxPercent: 18,
        total: 187500
      },
      {
        id: 'item-3',
        srNo: 3,
        description: 'Shipping charges',
        qty: 10,
        unit: 'Lot',
        rate: 120,
        taxPercent: 18,
        total: 1200
      }
    ],

    subtotal: 380300,
    taxRate: 18,
    taxAmount: 68454,
    roundOff: 0,
    grandTotal: 448754,
    amountInWords: 'Rupees Four Lakh Forty Eight Thousand Seven Hundred Fifty Four Only.',

    paymentTermsMilestones: [
      {
        id: 'm-1',
        percentage: 50,
        condition: 'After acceptance PO.',
        dueDate: '2026-02-05'
      },
      {
        id: 'm-2',
        percentage: 50,
        condition: 'Against successful testing video before dispatch, and in case of faulty components delivered vendor shall replace the components free of cost.',
        dueDate: '2026-02-20'
      }
    ],

    termsAndConditions: [
      'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.'
    ],

    status: 'Approved',
    createdAt: '2026-01-30T10:15:00Z',
    updatedAt: '2026-01-30T14:30:00Z',
    createdBy: 'Dhvanil Patel',
    attachments: [
      {
        id: 'att-1',
        name: 'Technical_Motor_Specs_ROV.pdf',
        size: 1420000,
        type: 'application/pdf',
        uploadedAt: '2026-01-30T10:20:00Z'
      }
    ]
  },
  {
    id: 'po-102',
    poNumber: 'MIPL/PO/2025-26/AUTOROB/014',
    poDate: '2026-02-01',
    dateOfSupply: '2026-02-18',
    reverseCharge: 'N',
    state: 'Gujarat',
    stateCode: '24',
    panNo: 'AAJCM0488L',
    currency: 'INR',

    vendorId: 'v-2',
    vendorName: 'Apex Robotics Systems',
    contactPerson: 'Siddharth Mehta',
    vendorPhone: '+91 98250 11234',
    vendorEmail: 'sales@apexrobotics.co.in',
    vendorAddress: 'Plot 42, GIDC Industrial Estate, Makarpura, Vadodara, Gujarat 390010',
    vendorGstNo: '24AAACR8890P1Z1',
    vendorState: 'Gujarat',

    deliveryAddress: '506, 5th Floor, Aarya Epoch, Ahmedabad, Gujarat - 380009',
    billingAddress: '506, 5th Floor, Aarya Epoch, Ahmedabad, Gujarat - 380009',

    items: [
      {
        id: 'item-201',
        srNo: 1,
        description: 'Mitsubishi FX5U Compact PLC Module (FX5U-64MT/ES)',
        qty: 4,
        unit: 'Set',
        rate: 48500,
        taxPercent: 18,
        total: 194000
      }
    ],

    subtotal: 194000,
    taxRate: 18,
    taxAmount: 34920,
    roundOff: 0,
    grandTotal: 228920,
    amountInWords: 'Rupees Two Lakh Twenty Eight Thousand Nine Hundred Twenty Only.',

    paymentTermsMilestones: [
      {
        id: 'm-201',
        percentage: 100,
        condition: '100% Payment against delivery within 15 days.',
        dueDate: '2026-03-05'
      }
    ],

    termsAndConditions: [
      'Standard 1 year manufacturer warranty applies.',
      'Delivery timeline must be strictly adhered to.'
    ],

    status: 'Pending',
    createdAt: '2026-02-01T09:00:00Z',
    updatedAt: '2026-02-01T09:00:00Z',
    createdBy: 'Rohan Sharma',
    attachments: []
  },
  {
    id: 'po-103',
    poNumber: 'MIPL/PO/2025-26/STRUCT/089',
    poDate: '2026-01-15',
    dateOfSupply: '2026-01-28',
    reverseCharge: 'N',
    state: 'Gujarat',
    stateCode: '24',
    panNo: 'AAJCM0488L',
    currency: 'INR',

    vendorId: 'v-3',
    vendorName: 'Precision CNC Machining',
    contactPerson: 'Anil Deshmukh',
    vendorPhone: '+91 99221 44556',
    vendorEmail: 'info@precisioncnc.in',
    vendorAddress: '110 Electronic Zone, Phase II, Peenya Industrial Area, Bengaluru, Karnataka 560058',
    vendorGstNo: '29ABCDE1234F1Z5',
    vendorState: 'Karnataka',

    deliveryAddress: '506, 5th Floor, Aarya Epoch, Ahmedabad, Gujarat - 380009',
    billingAddress: '506, 5th Floor, Aarya Epoch, Ahmedabad, Gujarat - 380009',

    items: [
      {
        id: 'item-301',
        srNo: 1,
        description: 'Anodized Aluminum Profile 80x80mm Heavy T-Slot',
        qty: 50,
        unit: 'Mtrs',
        rate: 3200,
        taxPercent: 18,
        total: 160000
      }
    ],

    subtotal: 160000,
    taxRate: 18,
    taxAmount: 28800,
    roundOff: 0,
    grandTotal: 188800,
    amountInWords: 'Rupees One Lakh Eighty Eight Thousand Eight Hundred Only.',

    paymentTermsMilestones: [
      {
        id: 'm-301',
        percentage: 100,
        condition: 'Full payment completed on delivery.',
        dueDate: '2026-01-28'
      }
    ],

    termsAndConditions: [
      'Material test certificate must accompany shipment.'
    ],

    status: 'Completed',
    createdAt: '2026-01-15T11:20:00Z',
    updatedAt: '2026-01-29T16:45:00Z',
    createdBy: 'Dhvanil Patel',
    attachments: []
  },
  {
    id: 'po-104',
    poNumber: 'MIPL/PO/2025-26/DRAFT/005',
    poDate: '2026-02-04',
    dateOfSupply: '2026-02-28',
    reverseCharge: 'N',
    state: 'Gujarat',
    stateCode: '24',
    panNo: 'AAJCM0488L',
    currency: 'INR',

    vendorId: 'v-1',
    vendorName: 'INGENIUM DRIVES',
    contactPerson: 'Mr. Rajesh Kumar',
    vendorPhone: '7770048249',
    vendorEmail: 'ingeniumgbs@gmail.com',
    vendorAddress: 'PAP J 10/02, Opp. Sharp auto, MIDC Bhosari, Pune, Maharashtra. 411026',
    vendorGstNo: '27FSQPK8765M1ZI',
    vendorState: 'Maharashtra',

    deliveryAddress: '506, 5th Floor, Aarya Epoch, Ahmedabad, Gujarat - 380009',
    billingAddress: '506, 5th Floor, Aarya Epoch, Ahmedabad, Gujarat - 380009',

    items: [
      {
        id: 'item-401',
        srNo: 1,
        description: 'High Speed Stepper Motor NEMA 34',
        qty: 10,
        unit: 'Pcs',
        rate: 12500,
        taxPercent: 18,
        total: 125000
      }
    ],

    subtotal: 125000,
    taxRate: 18,
    taxAmount: 22500,
    roundOff: 0,
    grandTotal: 147500,
    amountInWords: 'Rupees One Lakh Forty Seven Thousand Five Hundred Only.',

    paymentTermsMilestones: [],
    termsAndConditions: [],

    status: 'Draft',
    createdAt: '2026-02-04T15:00:00Z',
    updatedAt: '2026-02-04T15:00:00Z',
    createdBy: 'Dhvanil Patel',
    attachments: []
  }
];

export const initialReminders: Reminder[] = [
  {
    id: 'rem-1',
    poId: 'po-101',
    poNumber: 'MIPL/PO/2025-26/MINIROV/002',
    title: 'Verify testing video from Ingenium Drives',
    description: 'Check 50% milestone condition: Ensure motor speed and torque testing video is received before releasing 2nd milestone.',
    reminderDate: '2026-08-05', // Today
    reminderTime: '14:30',
    priority: 'High',
    notificationType: 'In-App',
    repeat: 'None',
    status: 'Pending',
    createdAt: '2026-01-30T14:00:00Z'
  },
  {
    id: 'rem-2',
    poId: 'po-102',
    poNumber: 'MIPL/PO/2025-26/AUTOROB/014',
    title: 'Follow up on Mitsubishi PLC dispatch status',
    description: 'Call Apex Robotics regarding expected supply date on Feb 18.',
    reminderDate: '2026-08-08',
    reminderTime: '11:00',
    priority: 'Medium',
    notificationType: 'Email',
    repeat: 'None',
    status: 'Pending',
    createdAt: '2026-02-01T10:00:00Z'
  },
  {
    id: 'rem-3',
    poId: 'po-101',
    poNumber: 'MIPL/PO/2025-26/MINIROV/002',
    title: 'Process 1st 50% Advance Payment',
    description: 'Finance department to disburse Rs 2,24,377 advance upon PO approval.',
    reminderDate: '2026-08-03', // Overdue
    reminderTime: '10:00',
    priority: 'High',
    notificationType: 'System',
    repeat: 'None',
    status: 'Overdue',
    createdAt: '2026-01-30T10:30:00Z'
  }
];

export const initialActivityLogs: ActivityLog[] = [
  {
    id: 'log-1',
    poId: 'po-101',
    poNumber: 'MIPL/PO/2025-26/MINIROV/002',
    timestamp: '2026-01-30T10:15:00Z',
    action: 'Created',
    actor: 'Dhvanil Patel',
    details: 'Purchase Order created for INGENIUM DRIVES with 3 line items.'
  },
  {
    id: 'log-2',
    poId: 'po-101',
    poNumber: 'MIPL/PO/2025-26/MINIROV/002',
    timestamp: '2026-01-30T10:20:00Z',
    action: 'Attachment Uploaded',
    actor: 'Dhvanil Patel',
    details: 'Uploaded Technical_Motor_Specs_ROV.pdf (1.4 MB)'
  },
  {
    id: 'log-3',
    poId: 'po-101',
    poNumber: 'MIPL/PO/2025-26/MINIROV/002',
    timestamp: '2026-01-30T14:30:00Z',
    action: 'Approved',
    actor: 'VP Engineering',
    details: 'Approved PO amount ₹4,48,754.00 for MiniROV Motor Assemblies.'
  },
  {
    id: 'log-4',
    poId: 'po-101',
    poNumber: 'MIPL/PO/2025-26/MINIROV/002',
    timestamp: '2026-01-30T14:35:00Z',
    action: 'Reminder Created',
    actor: 'Dhvanil Patel',
    details: 'Set high-priority reminder for testing video check.'
  }
];
