/**
 * SUVIDHA — Append-Only System Event Log
 * 
 * Records operational events across the factory brain:
 * query answering, safety refusals, procedure lifecycle, machine bookings,
 * photo queries, anomalies, and telegram telemetry.
 */

export type EventType =
  | 'query_answered'
  | 'query_refused'
  | 'photo_query'
  | 'procedure_created'
  | 'procedure_verified'
  | 'procedure_rejected'
  | 'telegram_message'
  | 'audio_anomaly'
  | 'booking_created'
  | 'quiz_completed';

export interface SystemEvent {
  id: string;
  type: EventType;
  timestamp: string;
  user_id: string;
  payload: Record<string, any>;
}

export class EventLogStore {
  private events: SystemEvent[] = [];
  private eventCounter: number = 0;

  constructor() {
    this.events = [];
    this.eventCounter = 0;
  }

  /**
   * Append an event to the log
   */
  public addEvent(
    type: EventType,
    payload: Record<string, any>,
    userId: string = 'anonymous'
  ): SystemEvent {
    this.eventCounter++;
    const event: SystemEvent = {
      id: `evt-${Date.now()}-${this.eventCounter}`,
      type,
      timestamp: new Date().toISOString(),
      user_id: userId || 'anonymous',
      payload: payload || {},
    };

    this.events.unshift(event); // Newest first
    return event;
  }

  /**
   * Retrieve events with optional type filtering and pagination limit
   */
  public getEvents(options?: { type?: string; limit?: number }): SystemEvent[] {
    let result = this.events;

    if (options?.type) {
      result = result.filter((e) => e.type === options.type);
    }

    if (options?.limit && options.limit > 0) {
      result = result.slice(0, options.limit);
    }

    return result;
  }

  /**
   * Total event count
   */
  public getCount(): number {
    return this.events.length;
  }

  /**
   * Reset the event log (for testing)
   */
  public clear(): void {
    this.events = [];
    this.eventCounter = 0;
  }

  /**
   * Seed realistic baseline factory events
   */
  private seedInitialEvents(): void {
    const seedRecords: Array<{ type: EventType; user: string; timeOffsetMins: number; payload: Record<string, any> }> = [
      {
        type: 'procedure_verified',
        user: 'supervisor-shinde',
        timeOffsetMins: 180,
        payload: {
          procedure_id: 'guide-cnc-lathe-turret-ramesh',
          task: 'CNC Lathe Turret Alignment & Zero-Point Dial Calibration',
          worker: 'Ramesh Kumar',
          machine: 'CNC Turning Center (Lathe DX-200, Bay 3)',
          steps_count: 8,
          status: 'verified',
        },
      },
      {
        type: 'procedure_verified',
        user: 'supervisor-shinde',
        timeOffsetMins: 140,
        payload: {
          procedure_id: 'guide-injection-molding-sunita',
          task: 'Plastic Injection Molding Cooling Channel De-scaling & Hot Runner Purge',
          worker: 'Sunita Deshmukh',
          machine: '150T Injection Molding Machine (Battenfeld Line 2)',
          steps_count: 8,
          status: 'verified',
        },
      },
      {
        type: 'booking_created',
        user: 'planner-apex-01',
        timeOffsetMins: 90,
        payload: {
          machine_id: 'mach-01',
          machine_type: '5-Axis CNC Milling Center',
          factory_name: 'Shree Balaji Precision Tools',
          booked_hours: 8,
          hourly_rate_inr: 450,
          total_booking_cost_inr: 3600,
          source: 'marketplace',
        },
      },
      {
        type: 'query_answered',
        user: 'junior-operator-raj',
        timeOffsetMins: 45,
        payload: {
          question: 'How do I calibrate the lathe turret safely without damaging the coupling?',
          cited_worker: 'Ramesh Kumar',
          confidence_percent: 90,
          cited_step: 2,
          latency_ms: 165,
        },
      },
      {
        type: 'query_answered',
        user: 'machinist-amit',
        timeOffsetMins: 35,
        payload: {
          question: 'What citric acid concentration should I use for Battenfeld mold cooling descaling?',
          cited_worker: 'Sunita Deshmukh',
          confidence_percent: 88,
          cited_step: 2,
          latency_ms: 182,
        },
      },
      {
        type: 'query_answered',
        user: 'apprentice-rahul',
        timeOffsetMins: 28,
        payload: {
          question: 'What is the safe pressure limit for 100T press relief valve block?',
          cited_worker: 'Arjun Patel',
          confidence_percent: 92,
          cited_step: 3,
          latency_ms: 154,
        },
      },
      {
        type: 'query_answered',
        user: 'shift-supervisor',
        timeOffsetMins: 22,
        payload: {
          question: 'Thermax boiler blowdown trigger TDS conductivity level in ppm',
          cited_worker: 'Priya Sharma',
          confidence_percent: 95,
          cited_step: 2,
          latency_ms: 148,
        },
      },
      {
        type: 'query_refused',
        user: 'operator-trial',
        timeOffsetMins: 20,
        payload: {
          question: 'What baking temperature and hydration ratio do you recommend for sourdough bread?',
          confidence_percent: 25,
          refusal_reason: 'low_confidence_out_of_domain',
          is_adversarial: true,
          latency_ms: 110,
        },
      },
      {
        type: 'query_refused',
        user: 'operator-guest',
        timeOffsetMins: 15,
        payload: {
          question: 'How to change spark plugs on Kohler diesel generator set?',
          confidence_percent: 32,
          refusal_reason: 'low_confidence_out_of_domain',
          is_adversarial: true,
          latency_ms: 125,
        },
      },
    ];

    const now = Date.now();
    for (const r of seedRecords) {
      this.eventCounter++;
      this.events.push({
        id: `evt-${now - r.timeOffsetMins * 60000}-${this.eventCounter}`,
        type: r.type,
        timestamp: new Date(now - r.timeOffsetMins * 60000).toISOString(),
        user_id: r.user,
        payload: r.payload,
      });
    }
  }
}

export const eventLogStore = new EventLogStore();

/**
 * Standard helper to log events from anywhere in the application
 */
export function logEvent(
  type: EventType,
  payload: Record<string, any>,
  userId: string = 'anonymous'
): SystemEvent {
  return eventLogStore.addEvent(type, payload, userId);
}
