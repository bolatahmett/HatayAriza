export type IncidentType = 'Water' | 'Electricity' | 'Sewer' | 'Road' | 'Internet' | 'Other';

export type IncidentFilter = 'All' | IncidentType;

export type ReportSort = 'newest' | 'oldest' | 'confirmed';

export type ReportStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export type Report = {
  id: string;
  latitude: number;
  longitude: number;
  incident_type: IncidentType;
  description: string;
  photo_url: string | null;
  status: ReportStatus;
  confirmation_count: number;
  created_at: string;
  updated_at: string;
  device_id?: string;
};

export type ReportInsert = Omit<
  Report,
  'id' | 'created_at' | 'updated_at' | 'confirmation_count' | 'device_id'
> & { confirmation_count?: number };

export type MyReportState = {
  ownedReportIds: string[];
  confirmedReportIds: string[];
};
