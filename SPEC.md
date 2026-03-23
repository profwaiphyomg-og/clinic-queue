# Dr Wai Phyo Maung's Clinic - Queue Management System

## Concept & Vision

A premium, minimalist queue management system for a luxury clinic. The design language evokes trust, calm, and efficiency — think high-end spa meets medical precision. The patient experience should feel effortless and reassuring; the admin dashboard should feel authoritative and clear; the waiting room display should feel like a modern airport departures board.

## Design Language

**Aesthetic:** Clinical luxury — clean whites, soft sage greens, warm grays. Generous whitespace. Typography that whispers "premium."

**Colors:**
- Primary: `#2D5A4A` (deep sage)
- Secondary: `#4A7C6F` (soft sage)
- Accent: `#C9A962` (warm gold)
- Background: `#FAFBFA` (off-white)
- Surface: `#FFFFFF` (white)
- Text Primary: `#1A2E28` (near-black green)
- Text Secondary: `#6B7C78` (muted sage)
- Success: `#3D8B6E`
- Warning: `#D4A84B`
- Danger: `#C25B56`

**Typography:**
- Headings: "Cormorant Garamond" (elegant serif)
- Body: "DM Sans" (clean sans-serif)
- Monospace (ticket numbers): "JetBrains Mono"

**Motion:**
- Entrance: fade-up, 300ms ease-out
- State changes: 200ms transitions
- Waiting room bounce: scale 1→1.15→1, 400ms spring
- Pulse animation for live indicator: opacity 1→0.5→1, 1.5s infinite

## Layout & Structure

### Patient Page (index.html)
- Centered card, max-width 480px
- Clinic logo/name header
- Form inputs: Name, Phone, Date (pre-filled today)
- "Join Queue" CTA button
- Post-join: Ticket display with estimated time, Now Serving, queue position
- Cancel booking option
- Retrieve existing booking section

### Admin Dashboard (admin.html)
- Left sidebar: navigation, doctor availability
- Main area: patient queue list
- Top bar: clinic name, consultation timer, next patient controls
- Calendar for setting availability

### Waiting Room Display (display.html)
- Full-screen, high-contrast
- Large queue number display (center)
- Now Serving indicator
- Live update indicator (top-right)
- Subtle branding at bottom

## Features & Interactions

### Patient Features
1. **Join Queue**
   - Input validation (name required, phone 10+ digits)
   - Generates ticket: `A-001` format (resets daily)
   - Calculates estimated arrival: `consultationStartTime + (position * 7mins)`
   - Stores in localStorage with phone as key
   - Shows confirmation with ticket, position, ETA

2. **Booking Status**
   - Auto-polls every 30 seconds
   - Shows "Updated X ago" with pulse during refresh
   - Pause/Resume button
   - Stops polling on visibility change, resumes on return
   - Retrieve by phone anytime

3. **Cancel Booking**
   - Confirmation modal
   - Removes from queue, recalculates positions

### Admin Features
1. **Patient Queue List**
   - Cards showing: ticket number, name, phone, booking time, status
   - Status badges: waiting, in-consultation, completed
   - Sorted by booking time

2. **Doctor Availability**
   - Set available days (Mon-Sun checkboxes)
   - Set start/end time
   - Bookings outside hours show warning

3. **Consultation Controls**
   - "Next Patient" → completes current, advances queue
   - "Delay +5 mins" → adjusts all ETAs
   - "Reset Queue" → clears all, resets counter to A-001
   - Estimated consultation start time input

4. **Consultation Timer**
   - Live timer on current patient card
   - Color coding:
     - Green: 0-7 minutes (normal)
     - Yellow: 7-15 minutes (extended)
     - Red: 15+ minutes (delayed)
   - Updates every second
   - Resets when no patient in consultation

### Waiting Room Display
- Auto-updates every 30 seconds
- Shows current serving number prominently
- "Live" indicator with last update time
- Bounce animation on number change

## Component Inventory

### Patient Form Card
- White card, subtle shadow, rounded corners (16px)
- States: default, loading (button spinner), success (ticket shown), error (shake + message)

### Ticket Display
- Large monospace ticket number
- Position badge, ETA, Now Serving counter
- Pulse animation on refresh

### Queue Position Badge
- Pill shape, sage green background
- States: waiting (sage), in-consultation (gold), completed (muted)

### Admin Patient Card
- Horizontal card with left accent border
- Shows name, phone, ticket, time, status
- Consultation timer if in-consultation

### Control Buttons
- Primary (sage): Next Patient
- Warning (gold): Delay +5
- Danger (red): Reset, Cancel
- Ghost style for secondary actions

### Live Indicator
- Small dot (green) + "Live" text
- Timestamp below: "Updated X ago"
- Pulse animation during active refresh

### Calendar Availability
- Week grid with toggleable day buttons
- Time inputs for start/end
- Disabled days grayed out

## Technical Approach

**Stack:**
- Node.js + Express backend
- Vanilla JS frontend (no framework needed)
- localStorage for patient persistence
- JSON file for queue/availability persistence

**API Endpoints:**
```
GET  /api/queue           → list all patients
POST /api/queue           → add patient {name, phone, date}
GET  /api/queue/:phone    → get patient by phone
PUT  /api/queue/:phone    → update patient status
DELETE /api/queue/:phone  → cancel booking
POST /api/queue/next      → advance queue
POST /api/queue/delay     → add 5min delay {minutes}
POST /api/queue/reset     → reset queue
GET  /api/status          → {nowServing, queueLength, consultationStart}
PUT  /api/status          → update consultation start time
GET  /api/availability    → get availability settings
PUT  /api/availability    → update availability
```

**Data Model:**
```json
{
  "patients": [
    {
      "id": "A-005",
      "name": "Maung Maung",
      "phone": "09123456789",
      "date": "2026-03-22",
      "status": "waiting|in-consultation|completed",
      "bookedAt": "2026-03-22T10:30:00Z",
      "consultationStartedAt": null
    }
  ],
  "currentTicketNumber": 5,
  "consultationStartTime": "09:00",
  "delayMinutes": 0,
  "availability": {
    "days": [true, true, true, true, true, false, false],
    "startTime": "09:00",
    "endTime": "17:00"
  }
}
```

**Storage:** `data/clinic.json` for all persistent data.

**Port:** 3000
