# PixelWind - Student Training & Certificate Management System

A production-ready full-stack SaaS application for managing student internship training and certificate issuance.

---

## Tech Stack

**Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Radix UI, Framer Motion, Recharts, TanStack React Query, Zod, React Icons

**Backend:** Node.js, Express 5, TypeScript

**Database:** MongoDB Atlas + Mongoose

**Auth:** JWT + bcryptjs

---

## Setup Instructions

### 1. Configure Environment

Edit `backend/.env` and set your MongoDB Atlas URI:

```
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/pixelwind?retryWrites=true&w=majority
JWT_SECRET=your_strong_secret_here
PORT=5000
```

### 2. Install & Run Backend

```bash
cd backend
npm install
npm run dev
```

### 3. Install & Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at: http://localhost:5173  
Backend API runs at: http://localhost:5000

---

## First-Time Setup

After starting the backend, create the first Super Admin directly in MongoDB Atlas:

1. Open MongoDB Compass or Atlas UI
2. In the `users` collection, insert:

```json
{
  "username": "Super Admin",
  "email": "superadmin@pixelwind.com",
  "password": "$2a$12$...",
  "role": "SUPER_ADMIN",
  "isFirstLogin": false,
  "isActive": true
}
```

Or use this helper script (from backend folder):

```bash
node -e "
const bcrypt = require('bcryptjs');
bcrypt.hash('Admin@123', 12).then(hash => console.log(hash));
"
```

Copy the hash and insert into MongoDB with the JSON above.

---

## Roles & Access

| Role | Access |
|------|--------|
| SUPER_ADMIN | Full access including admin management |
| ADMIN | All access except admin management |
| STUDENT | Own data only (attendance, fees, certs, modules) |

---

## Certificate Eligibility Rules

A student receives a certificate ONLY when ALL three conditions are met:
1. Today's date >= Batch End Date
2. Due Amount === 0 (fees fully paid)
3. Attendance >= 75%

---

## Student ID Format

Auto-generated: `PW-YYYY-XXXX`  
Example: `PW-2026-0001`

## Admin Employee ID Format

Auto-generated: `EMP-ADMIN-XXXX`  
Example: `EMP-ADMIN-0001`
