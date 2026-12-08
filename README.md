# Student Management System

A full-stack web application built with **React.js**, **Node.js / Express.js**, and **MySQL**.

---

## 📁 Project Structure

```text
Student Management System/
├── backend/
│   ├── config/
│   │   └── db.js                 # MySQL connection pool & automatic table schema creation
│   ├── middleware/
│   │   └── authMiddleware.js     # JWT token verification for protected routes
│   ├── routes/
│   │   ├── authRoutes.js         # Student registration & login endpoints
│   │   └── studentRoutes.js      # CRUD endpoints (Add, View, Edit, Delete, Stats)
│   ├── .env                      # Database & server credentials (DB_PASSWORD, PORT, etc.)
│   ├── .env.example              # Template environment configuration
│   ├── schema.sql                # SQL database & table creation script
│   ├── server.js                 # Express server entry point
│   └── package.json
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── AuthModal.jsx             # Student Registration & Login UI
    │   │   ├── DashboardOverview.jsx     # Overview statistics & metrics
    │   │   ├── StudentList.jsx           # Student directory, search & filters
    │   │   ├── StudentFormModal.jsx      # Add & Edit Student Modal
    │   │   ├── StudentDetailsModal.jsx   # View Student profile details
    │   │   └── Navbar.jsx                # Header bar & navigation
    │   ├── services/
    │   │   └── api.js                    # Fetch client for auth & CRUD operations
    │   ├── App.jsx                       # Main application state and layout
    │   ├── index.css                     # Complete responsive styling
    │   └── main.jsx
    └── package.json
```

---

## ⚙️ Prerequisites

1. **Node.js** (v18 or newer)
2. **MySQL Server** (e.g. MySQL 8.0 Community Server or XAMPP)

---

## 🗄️ Step 1: Configure MySQL Database

1. Open your MySQL client (MySQL Workbench, phpMyAdmin, or MySQL Command Line).
2. Execute the schema file in [backend/schema.sql](file:///c:/Users/88016/Desktop/Student%20Management%20System/backend/schema.sql):
   ```sql
   CREATE DATABASE IF NOT EXISTS student_management;
   ```
   *(The backend server will also automatically create the `users` and `students` tables and seed initial sample data on first start).*

3. Open [backend/.env](file:///c:/Users/88016/Desktop/Student%20Management%20System/backend/.env) in VS Code and set your MySQL root password:
   ```env
   PORT=5000
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=YOUR_MYSQL_PASSWORD_HERE
   DB_NAME=student_management
   JWT_SECRET=super_secret_jwt_key_student_management_2026
   ```

---

## 🚀 Step 2: Running the Application in VS Code

You can run both backend and frontend using two terminal tabs in VS Code (`Terminal -> New Terminal` or `Ctrl + Shift + \``):

### Terminal 1: Start Backend (Node.js + Express)
```powershell
cd backend
npm run dev
```
*You will see:*
```text
===============================================
🚀 Server running on: http://localhost:5000
📡 Ready for requests from React frontend
===============================================
✅ Connected to MySQL database successfully!
```

### Terminal 2: Start Frontend (React + Vite)
```powershell
cd frontend
npm run dev
```
*You will see the local URL (usually `http://localhost:5173/`).*
Open this URL in your web browser.

---

## 🎯 Features Implemented

1. **Student Registration**: New students can register with their name, email, and password.
2. **Student Login**: Secure authentication with hashed passwords (`bcryptjs`) and JWT session tokens.
3. **Student Dashboard Overview**: Real-time KPI statistics (Total Students, Active Count, Department Distribution, Average CGPA).
4. **Student Directory & Search**: Real-time instant search by name, ID, email, or course, plus department and status filters.
5. **Add New Student**: Modal form with field validation.
6. **Edit Student Information**: Update student contact info, department, course, CGPA, and status.
7. **View Student Details**: Dedicated modal displaying full profile, academic info, and personal details.
8. **Delete Student Record**: Safe delete with confirmation prompt.
