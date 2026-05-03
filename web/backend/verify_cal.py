from services.cal_service import cal_service
import json

def verify_cal_connection():
    print("Fetching Cal.com Event Types...")
    try:
        events = cal_service.get_event_types()
        print(f"Found {len(events)} event types:")
        print(json.dumps(events, indent=2))
        
        if len(events) == 0:
            print("\nWARNING: No event types found. Check if CAL_KEY is correct and user has created event types in Cal.com.")
            
    except Exception as e:
        print(f"Error fetching event types: {e}")

if __name__ == "__main__":
    verify_cal_connection()
