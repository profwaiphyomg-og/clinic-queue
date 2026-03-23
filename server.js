const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'clinic.json');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize data file
function initData() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const today = new Date().toISOString().split('T')[0];
    const defaultData = {
      patients: [],
      currentTicketNumber: 0,
      consultationStartTime: "09:00",
      delayMinutes: 0,
      lastUpdated: new Date().toISOString(),
      availability: {
        days: [true, true, true, true, true, false, false],
        startTime: "09:00",
        endTime: "17:00"
      }
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2));
  }
}

// Read data
function readData() {
  try {
    const content = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(content);
  } catch (e) {
    initData();
    return readData();
  }
}

// Write data
function writeData(data) {
  data.lastUpdated = new Date().toISOString();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Get today's date string (local time)
function getToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Generate ticket number
function generateTicket(data) {
  const today = getToday();
  // Check if we need to reset for a new day
  const existingToday = data.lastTicketDate || today;
  if (existingToday !== today) {
    data.currentTicketNumber = 0;
    data.lastTicketDate = today;
  }
  data.currentTicketNumber++;
  return 'A-' + String(data.currentTicketNumber).padStart(3, '0');
}

// Check if within available hours
function isWithinAvailability(dateStr, data) {
  const avail = data.availability;
  const appointmentDate = new Date(dateStr + 'T00:00:00');
  const dayOfWeek = appointmentDate.getDay();
  
  // Only check if clinic is open on this day of week
  if (!avail.days[dayOfWeek]) {
    return { valid: false, message: 'Clinic is closed on this day' };
  }
  
  // Note: Time-of-day restrictions removed - patients can book anytime
  // Clinic hours only affect when patients should arrive, not when they can book
  
  return { valid: true };
}

// Calculate estimated arrival time
function calculateETA(position, data) {
  const [startH, startM] = data.consultationStartTime.split(':').map(Number);
  const baseDate = new Date();
  baseDate.setHours(startH, startM, 0, 0);
  
  const totalMinutes = position * 7 + data.delayMinutes;
  baseDate.setMinutes(baseDate.getMinutes() + totalMinutes);
  
  return baseDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

// Get queue position
function getPosition(ticketId, patients) {
  const waiting = patients.filter(p => p.status === 'waiting');
  const index = waiting.findIndex(p => p.id === ticketId);
  return index === -1 ? null : index + 1;
}

// API Routes

// Get all patients
app.get('/api/queue', (req, res) => {
  const data = readData();
  const today = getToday();
  const todayPatients = data.patients.filter(p => p.date === today);
  const nowServing = todayPatients.find(p => p.status === 'in-consultation');
  
  res.json({
    patients: todayPatients,
    nowServing: nowServing ? nowServing.id : null,
    queueLength: todayPatients.filter(p => p.status === 'waiting').length,
    consultationStartTime: data.consultationStartTime,
    delayMinutes: data.delayMinutes
  });
});

// Get patient by phone
app.get('/api/queue/:phone', (req, res) => {
  const data = readData();
  const phone = req.params.phone;
  const today = getToday();
  
  // Find patient by phone (prioritize today's booking)
  let patient = data.patients.find(p => p.phone === phone && p.date === today);
  
  // If not found today, find most recent
  if (!patient) {
    const samePhone = data.patients.filter(p => p.phone === phone);
    if (samePhone.length > 0) {
      patient = samePhone.sort((a, b) => new Date(b.bookedAt) - new Date(a.bookedAt))[0];
    }
  }
  
  if (!patient) {
    return res.status(404).json({ error: 'No booking found' });
  }
  
  const position = getPosition(patient.id, data.patients.filter(p => p.date === today));
  const eta = position ? calculateETA(position, data) : null;
  const nowServing = data.patients.find(p => p.status === 'in-consultation' && p.date === today);
  
  res.json({
    ...patient,
    position,
    eta,
    nowServing: nowServing ? nowServing.id : null,
    queueLength: data.patients.filter(p => p.date === today && p.status === 'waiting').length
  });
});

// Add patient
app.post('/api/queue', (req, res) => {
  const { name, phone, date } = req.body;
  
  if (!name || !phone) {
    return res.status(400).json({ error: 'Name and phone are required' });
  }
  
  const data = readData();
  
  // Check availability
  const availCheck = isWithinAvailability(date || getToday(), data);
  if (!availCheck.valid) {
    return res.status(400).json({ error: availCheck.message });
  }
  
  // Check if already has a booking for this specific date
  const bookingDate = date || getToday();
  const existing = data.patients.find(p => p.phone === phone && p.date === bookingDate);
  if (existing) {
    return res.status(400).json({ error: 'You already have a booking for this date' });
  }
  
  // Generate ticket
  const ticketId = generateTicket(data);
  
  const patient = {
    id: ticketId,
    name,
    phone,
    date: bookingDate,
    status: 'waiting',
    bookedAt: new Date().toISOString(),
    consultationStartedAt: null
  };
  
  data.patients.push(patient);
  writeData(data);
  
  const position = getPosition(ticketId, data.patients.filter(p => p.date === bookingDate));
  const eta = calculateETA(position, data);
  
  res.json({
    ...patient,
    position,
    eta,
    queueLength: data.patients.filter(p => p.date === bookingDate && p.status === 'waiting').length
  });
});

// Update patient status
app.put('/api/queue/:phone', (req, res) => {
  const { phone } = req.params;
  const { status } = req.body;
  const data = readData();
  
  const patient = data.patients.find(p => p.phone === phone && p.date === getToday());
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }
  
  if (status === 'completed' && patient.status === 'in-consultation') {
    patient.status = 'completed';
    patient.consultationEndedAt = new Date().toISOString();
  } else if (status === 'in-consultation') {
    // Clear any existing in-consultation
    data.patients.forEach(p => {
      if (p.status === 'in-consultation' && p.date === getToday()) {
        p.status = 'completed';
        p.consultationEndedAt = new Date().toISOString();
      }
    });
    patient.status = 'in-consultation';
    patient.consultationStartedAt = new Date().toISOString();
  }
  
  writeData(data);
  res.json(patient);
});

// Cancel booking
app.delete('/api/queue/:phone', (req, res) => {
  const { phone } = req.params;
  const data = readData();
  const today = getToday();
  
  const index = data.patients.findIndex(p => p.phone === phone && p.date === today);
  if (index === -1) {
    return res.status(404).json({ error: 'Booking not found' });
  }
  
  data.patients.splice(index, 1);
  writeData(data);
  
  res.json({ success: true });
});

// Next patient
app.post('/api/queue/next', (req, res) => {
  const data = readData();
  const today = getToday();
  const todayPatients = data.patients.filter(p => p.date === today);
  
  // Complete current patient
  const current = todayPatients.find(p => p.status === 'in-consultation');
  if (current) {
    current.status = 'completed';
    current.consultationEndedAt = new Date().toISOString();
  }
  
  // Find next waiting
  const waiting = todayPatients.filter(p => p.status === 'waiting');
  if (waiting.length > 0) {
    waiting[0].status = 'in-consultation';
    waiting[0].consultationStartedAt = new Date().toISOString();
  }
  
  writeData(data);
  
  res.json({
    completed: current ? current.id : null,
    nowServing: waiting.length > 0 ? waiting[0].id : null,
    queueLength: data.patients.filter(p => p.date === today && p.status === 'waiting').length
  });
});

// Add delay
app.post('/api/queue/delay', (req, res) => {
  const { minutes = 5 } = req.body;
  const data = readData();
  data.delayMinutes += parseInt(minutes);
  writeData(data);
  res.json({ delayMinutes: data.delayMinutes });
});

// Reset queue
app.post('/api/queue/reset', (req, res) => {
  const data = readData();
  const today = getToday();
  
  // Remove all today's patients
  data.patients = data.patients.filter(p => p.date !== today);
  data.currentTicketNumber = 0;
  data.delayMinutes = 0;
  writeData(data);
  
  res.json({ success: true });
});

// Get/set consultation start time
app.get('/api/status', (req, res) => {
  const data = readData();
  res.json({
    consultationStartTime: data.consultationStartTime,
    delayMinutes: data.delayMinutes
  });
});

app.put('/api/status', (req, res) => {
  const { consultationStartTime } = req.body;
  const data = readData();
  if (consultationStartTime) {
    data.consultationStartTime = consultationStartTime;
  }
  writeData(data);
  res.json({ consultationStartTime: data.consultationStartTime });
});

// Availability
app.get('/api/availability', (req, res) => {
  const data = readData();
  res.json(data.availability);
});

app.put('/api/availability', (req, res) => {
  const data = readData();
  const { days, startTime, endTime } = req.body;
  
  if (days) data.availability.days = days;
  if (startTime) data.availability.startTime = startTime;
  if (endTime) data.availability.endTime = endTime;
  
  writeData(data);
  res.json(data.availability);
});

// Serve static files
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/display', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'display.html'));
});

// Initialize and start
initData();
app.listen(PORT, () => {
  console.log(`🏥 Dr Wai Phyo Maung's Clinic Queue System`);
  console.log(`   Patient Portal: http://localhost:${PORT}`);
  console.log(`   Admin Dashboard: http://localhost:${PORT}/admin`);
  console.log(`   Waiting Display: http://localhost:${PORT}/display`);
});
