/** Editorial summaries derived from data/projects.ts; diagrams describe architecture, not live telemetry. */
export interface ProjectProfile {
  purpose: string;
  audience: string;
  inputs: string[];
  process: string;
  outputs: string[];
  boundary: string;
  mode: 'review' | 'offline' | 'defence' | 'simulation' | 'verification' | 'private';
}

export const projectProfiles: Record<string, ProjectProfile> = {
  'apex-nexus': {
    purpose: 'Tracks presidential directives, verifies field evidence, and drafts briefings for Secretariat review.',
    audience: 'Secretariat teams and field monitors',
    inputs: ['MDA progress reports', 'Field evidence'], process: 'Directive tracking', outputs: ['Secretariat review', 'Executive briefing'],
    boundary: 'A person reviews each AI briefing before it reaches the Convener.', mode: 'review',
  },
  ugems: {
    purpose: 'Phase 1 foundation for offline-first school management.',
    audience: 'Schools and district education officers',
    inputs: ['School computer', 'Classroom attendance'], process: 'Encrypted local records', outputs: ['Sync when connected', 'National reporting'],
    boundary: 'The design separates local records, synchronisation and reporting.', mode: 'offline',
  },
  ugadon: {
    purpose: 'GDR-listed giving concept designed for mobile money and USSD.',
    audience: 'Campaign organisers, donors, and reviewers',
    inputs: ['Identity verification', 'Campaign evidence'], process: 'Campaign review', outputs: ['Payment collection', 'Milestone disbursement'],
    boundary: 'The design separates campaign review from payment processing. Provider connections and registration checks are proposals.', mode: 'verification',
  },
  ipsas: {
    purpose: 'GDR-listed proposal for AI-assisted patent examination.',
    audience: 'Software patent examiners',
    inputs: ['Patent application', 'Prior-art databases'], process: 'Technical analysis', outputs: ['Examiner review', 'ARIPO export'],
    boundary: 'The design separates document intake, search and examiner review.', mode: 'review',
  },
  gap: {
    purpose: 'Brings police case analysis, evidence management, and operational intelligence into one officer-led workflow.',
    audience: 'Investigators and oversight teams',
    inputs: ['Case records', 'Evidence'], process: 'Advisory analysis', outputs: ['Officer decision', 'Oversight audit trail'],
    boundary: 'The design records AI recommendations alongside human decisions and their cited authority.', mode: 'review',
  },
  govsef: {
    purpose: 'Audits government IT systems and prepares technical fixes and plain-language reports from the same scan.',
    audience: 'Government IT teams and department leaders',
    inputs: ['Infrastructure scan', 'Configuration checks'], process: 'Security findings', outputs: ['Executive report', 'Remediation playbook'],
    boundary: 'An administrator approves each remediation playbook before execution.', mode: 'review',
  },
  sentect: {
    purpose: 'Detects telecom fraud by connecting network, account, and mobile-money signals in one trust graph.',
    audience: 'Telecom fraud and network security analysts',
    inputs: ['Network signalling', 'Subscriber accounts', 'Mobile-money events'], process: 'Trust graph analysis', outputs: ['Anomaly signals', 'Analyst investigation'],
    boundary: 'Observation only: the architecture reads events without writing to production systems.', mode: 'defence',
  },
  yeracle: {
    purpose: 'Simulates attack paths against a telecom digital twin so security teams can address weaknesses before an attack.',
    audience: 'Telecom security and red-team analysts',
    inputs: ['Network digital twin', 'Threat intelligence'], process: 'Attack-path simulation', outputs: ['Ranked weaknesses', 'SENTECT rule proposals'],
    boundary: 'Simulation stays inside the digital twin; proposed detection rules feed back into supervised review.', mode: 'simulation',
  },
  'nk-uzima': {
    purpose: 'Community health software in development for offline record keeping.',
    audience: 'Community health workers and programme teams',
    inputs: ['Offline patient visit', 'USSD access'], process: 'Community health records', outputs: ['Treatment follow-up', 'DHIS2 reporting'],
    boundary: 'The design separates local care records from reporting summaries.', mode: 'offline',
  },
  'crop-circles': {
    purpose: 'GDR-listed agricultural marketplace designed for USSD and SMS.',
    audience: 'Smallholder farmers, buyers, and transporters',
    inputs: ['App or USSD request', 'Market and weather data'], process: 'Farm marketplace', outputs: ['Buyer and logistics match', 'Mobile-money payment'],
    boundary: 'The design separates proposed access channels from market information and payment options.', mode: 'offline',
  },
  'mubs-ec': {
    purpose: 'Student guild election system design for MUBS.',
    audience: 'Students and university election administrators',
    inputs: ['Student verification', 'Faculty ballot'], process: 'Anonymised vote token', outputs: ['Ballot count', 'Election audit trail'],
    boundary: 'The design separates eligibility checks from the recording of ballot choices.', mode: 'private',
  },
  yokoshing: {
    purpose: 'Proposed school canteen payments using NFC cards.',
    audience: 'Students, parents, and school canteens',
    inputs: ['Student NFC tap', 'Parent top-up'], process: 'Local balance check', outputs: ['Signed payment queue', 'Reconcile when connected'],
    boundary: 'The design includes offline transactions and later reconciliation.', mode: 'offline',
  },
  veripath: {
    purpose: 'Prototype for driver alerts and shared road hazard reports.',
    audience: 'Drivers and vehicle-system teams',
    inputs: ['Driver-state signals', 'Road sensor reports'], process: 'Driver / road assessment', outputs: ['Driver suggestions', 'Shared hazard memory'],
    boundary: 'The design separates driver monitoring from road hazard reporting.', mode: 'private',
  },
  kreesp: {
    purpose: 'Proposed supply chain checks using sensor readings, images and documents.',
    audience: 'Supply-chain operators and auditors',
    inputs: ['Shipment sensors', 'Images and documents'], process: 'Shipment risk assessment', outputs: ['Verification decision', 'On-chain audit record'],
    boundary: 'The design links each review decision to supporting evidence.', mode: 'verification',
  },
  'vais-voice-ai': {
    purpose: 'Audio archive search and transcription in development.',
    audience: 'Teams working with interviews and recorded briefings',
    inputs: ['Audio recording', 'Archive query'], process: 'Local transcription / search', outputs: ['Timestamped transcript', 'Retrieved passages'],
    boundary: 'The design includes local processing for sensitive audio.', mode: 'private',
  },
};
