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

export type ReportInsert = Pick<
  Report,
  'latitude' | 'longitude' | 'incident_type' | 'description'
> & { photo_path?: string | null };

export type MyReportState = {
  ownedReportIds: string[];
  confirmedReportIds: string[];
};
