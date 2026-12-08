-- Student Management System Database Schema
-- Run this script in MySQL Workbench or via MySQL command line:
-- mysql -u root -p < schema.sql

CREATE DATABASE IF NOT EXISTS student_management;
USE student_management;

-- Table for User/Student Accounts (Registration & Login)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'student',
    linked_student_id INT NULL,
    token_version INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS password_reset_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    code_hash VARCHAR(255) NOT NULL,
    attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    request_ip VARCHAR(45) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_password_reset_user_created (user_id, created_at),
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Table for Student Records (Dashboard, Add, Edit, Delete, View)
CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id VARCHAR(50) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(30),
    department VARCHAR(100) NOT NULL,
    section VARCHAR(50) NOT NULL DEFAULT 'A',
    course VARCHAR(100) NOT NULL,
    year_of_study VARCHAR(20) NOT NULL,
    cgpa DECIMAL(3, 2) DEFAULT 0.00,
    address TEXT,
    enrollment_date DATE,
    status ENUM('Active', 'Inactive', 'Graduated', 'Suspended') DEFAULT 'Active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Optional sample initial records
INSERT INTO students (student_id, first_name, last_name, email, phone, department, section, course, year_of_study, cgpa, address, enrollment_date, status)
VALUES 
('STU-1001', 'Alex', 'Johnson', 'alex.j@example.com', '+1-555-0101', 'Computer Science', 'A', 'B.Sc. Software Engineering', '3rd Year', 3.85, '123 Campus Way, Tech City', '2023-09-01', 'Active'),
('STU-1002', 'Sophia', 'Martinez', 'sophia.m@example.com', '+1-555-0102', 'Business Administration', 'B', 'BBA Finance', '2nd Year', 3.65, '45 Elm Street, Westville', '2024-09-01', 'Active'),
('STU-1003', 'Liam', 'Chen', 'liam.c@example.com', '+1-555-0103', 'Electrical Engineering', 'A', 'B.Sc. Electronics', '4th Year', 3.92, '789 Innovation Ave, North Hall', '2022-09-01', 'Active')
ON DUPLICATE KEY UPDATE id=id;
