const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { initializeDatabase } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const academicRoutes = require('./routes/academicRoutes');
const examRoutes = require('./routes/examRoutes');
const facultyRoutes = require('./routes/facultyRoutes');
const feesRoutes = require('./routes/feesRoutes');
const contactRoutes = require('./routes/contactRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: '*', // Allows React frontend to connect
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/academics', academicRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/faculty', facultyRoutes);
app.use('/api/fees', feesRoutes);
app.use('/api/contact', contactRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Student Management System Backend is running smoothly.' });
});

// Root route
app.get('/', (req, res) => {
  res.send('<h3>Student Management System API is operational. Access endpoints via /api/...</h3>');
});

// Initialize Database before accepting API requests
initializeDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`🚀 Server running on: http://localhost:${PORT}`);
    console.log(`📡 Ready for requests from React frontend`);
    console.log(`===============================================`);
  });
}).catch((error) => {
  console.error('Failed to initialize the database:', error);
  process.exit(1);
});
