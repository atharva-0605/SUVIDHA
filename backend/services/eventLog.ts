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
