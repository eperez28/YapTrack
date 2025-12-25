# YapTrack - Voice-Powered Workout Tracker

## Overview

YapTrack is a mobile fitness tracking application built with React Native and Expo. Users can log workouts by speaking into their phone, with AI-powered voice transcription that parses exercises, sets, reps, and cardio metrics automatically. The app provides a dashboard view, workout history, statistics tracking, and user profiles.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework:** React Native with Expo SDK 54
- Uses Expo Router for file-based routing
- Native Stack Navigator for screen transitions with gesture support
- Bottom Tab Navigator with 4 tabs (Dashboard, History, Stats, Profile) plus a floating action button for voice input

**State Management:**
- TanStack Query for server state and caching
- Local state with React hooks
- AsyncStorage for persistent local data (workouts, user preferences)

**UI/UX Approach:**
- Custom theming system with light/dark mode support
- Reanimated for smooth animations
- Gesture Handler for swipe interactions
- Expo Glass Effect for iOS liquid glass styling
- Blur effects on headers and overlays

**Path Aliases:**
- `@/` maps to `./client/`
- `@shared/` maps to `./shared/`

### Backend Architecture

**Server:** Express.js with TypeScript
- Single entry point at `server/index.ts`
- CORS configured for Replit domains
- Serves landing page for web visitors

**API Design:**
- RESTful endpoints under `/api/`
- Primary endpoint: `POST /api/parse-workout` - sends voice transcript to Gemini AI for structured workout parsing

**AI Integration:**
- Uses Replit AI Integrations (Gemini-compatible API)
- No external API key required - uses `AI_INTEGRATIONS_GEMINI_API_KEY` and `AI_INTEGRATIONS_GEMINI_BASE_URL` environment variables
- Supports models: gemini-2.5-flash, gemini-2.5-pro, gemini-2.5-flash-image

### Data Storage

**Local Storage (Current):**
- AsyncStorage for workouts and user preferences
- In-memory storage for user auth (MemStorage class)

**Database Schema (Prepared for PostgreSQL):**
- Drizzle ORM with PostgreSQL dialect
- Users table with id, username, password
- Conversations and Messages tables for chat functionality
- Migrations stored in `./migrations/`

### Voice Input Flow

1. User taps FAB to open VoiceInputScreen
2. Expo Audio records voice
3. Audio sent to server for transcription (needs transcription service integration)
4. Transcript sent to `/api/parse-workout`
5. Gemini AI parses into structured exercise data
6. User confirms/edits on WorkoutConfirmScreen
7. Workout saved to AsyncStorage

### Navigation Structure

```
RootStackNavigator
├── Main (MainTabNavigator)
│   ├── Dashboard
│   ├── History
│   ├── Stats
│   └── Profile
├── VoiceInput (modal)
└── WorkoutConfirm (modal with parsed data)
```

## External Dependencies

### AI Services
- **Replit AI Integrations** - Gemini API access via Replit's proxy service
  - Environment: `AI_INTEGRATIONS_GEMINI_API_KEY`, `AI_INTEGRATIONS_GEMINI_BASE_URL`
  - Used for: Workout parsing, chat functionality, image generation

### Database
- **PostgreSQL** - Configured via `DATABASE_URL` environment variable
- **Drizzle ORM** - Schema in `shared/schema.ts`, config in `drizzle.config.ts`

### Audio/Recording
- **Expo Audio** - Voice recording on mobile
- **Expo File System** - Audio file handling

### Build & Development
- **Expo** - React Native development platform
- **tsx** - TypeScript execution for server
- **esbuild** - Server bundling for production

### Key Expo Packages
- expo-av (audio)
- expo-haptics (tactile feedback)
- expo-blur (visual effects)
- expo-glass-effect (iOS 18+ styling)
- expo-image (optimized image loading)