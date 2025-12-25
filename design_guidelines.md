# YapTrack Design Guidelines

## Architecture Decisions

### Authentication
**Auth Required** - The app needs persistent workout data and user accounts.

**Implementation:**
- Use SSO with Apple Sign-In (iOS) and Google Sign-In
- Mock auth flow in prototype with local state
- Include login/signup screens with privacy policy & terms of service placeholder links
- Profile screen must include:
  - User avatar (generate 3 fitness-themed preset avatars: athletic silhouette, dumbbell icon, running figure)
  - Display name field
  - Log out with confirmation alert
  - Settings > Account > Delete account (double confirmation)

### Navigation Architecture
**Tab Navigation** (4 tabs + floating action button)

**Tabs:**
1. **Dashboard** - View workout summary, recent activity, weekly stats
2. **History** - Browse all logged workouts chronologically
3. **Stats** - Charts and insights (strength trends, cardio progress)
4. **Profile** - User settings, preferences, account management

**Floating Action Button (FAB):**
- Positioned center-bottom above tab bar
- Primary action: "Log Workout" (microphone icon)
- Opens voice recording modal

### Screen Specifications

#### 1. Dashboard Screen
**Purpose:** Quick overview of recent workouts and weekly progress

**Layout:**
- Transparent navigation header with greeting ("Hey [Name]") and settings gear icon (right)
- Root view: ScrollView with safe area insets (top: insets.top + Spacing.xl, bottom: tabBarHeight + Spacing.xl)
- Content sections:
  - Today's summary card (calories, duration, exercises completed)
  - Weekly chart (bar graph showing workout frequency)
  - Recent workouts list (last 5, card-based with exercise icons)

**Components:** Header text, stat cards with icons, mini bar chart, workout preview cards, empty state illustration if no workouts

#### 2. Voice Input Modal (Triggered by FAB)
**Purpose:** Capture workout via voice and display AI transcription

**Layout:**
- Native modal presentation (full screen)
- Header: "Log Workout" title, close button (top-left)
- Main area: Centered animated microphone visualization
- Bottom sheet: Live transcription display with scrolling text
- Footer: "Stop Recording" button (red), "Cancel" button (ghost)

**Interaction:**
- Tap FAB → Modal slides up → Auto-start recording
- Microphone pulses during active recording
- Real-time transcription appears as user speaks
- AI processes on "Stop Recording" → Shows confirmation screen

**Components:** Animated microphone circle, waveform visualization, scrolling text area, action buttons

#### 3. Workout Confirmation Screen
**Purpose:** Review AI-parsed workout before saving

**Layout:**
- Default navigation header with "Confirm Workout" title, back button (left), "Save" button (right)
- Root view: ScrollView (non-scrollable form style)
- Safe area insets: top: Spacing.xl, bottom: insets.bottom + Spacing.xl
- Content: Parsed workout details in editable fields
  - Exercise name
  - Sets/Reps or Distance/Time (conditional based on exercise type)
  - Weight (if applicable)
  - Notes field
- Buttons in header (Save/Cancel)

**Components:** Form inputs, segmented control (Strength/Cardio), number pickers, text input

#### 4. History Screen
**Purpose:** Browse all logged workouts chronologically

**Layout:**
- Default navigation header with "History" title, filter icon (right)
- Root view: FlatList with search bar in header
- Safe area insets: top: Spacing.xl, bottom: tabBarHeight + Spacing.xl
- Content: Grouped workout cards by date (Today, Yesterday, This Week, etc.)

**Components:** Search bar, date section headers, workout cards with icons and key stats, swipe-to-delete action

#### 5. Stats Screen
**Purpose:** Visualize workout trends and personal records

**Layout:**
- Transparent navigation header with "Stats" title, date range picker (right)
- Root view: ScrollView
- Safe area insets: top: insets.top + Spacing.xl, bottom: tabBarHeight + Spacing.xl
- Content sections:
  - Time period selector (Week/Month/Year tabs)
  - Total stats cards (total workouts, total weight lifted, total distance)
  - Line charts (workout frequency, volume over time)
  - Personal records list (PRs for each exercise)

**Components:** Segmented control, stat cards, line/bar charts, PR cards with trophy icons

#### 6. Profile Screen
**Purpose:** Manage account, preferences, app settings

**Layout:**
- Default navigation header with "Profile" title
- Root view: ScrollView
- Safe area insets: top: Spacing.xl, bottom: tabBarHeight + Spacing.xl
- Content sections:
  - User info card (avatar, name, edit button)
  - Preferences (units: lbs/kg toggle, distance: mi/km toggle)
  - Notifications toggle
  - Settings > Account > Delete account
  - Log out button (bottom, red text)

**Components:** Avatar picker, text input, toggles, list items with chevrons, destructive button

## Design System

### Color Palette
**Primary:** Vibrant Blue (#2E7CF6) - Energy and tech-forward
**Secondary:** Electric Green (#00D97E) - Success, completion
**Accent:** Coral (#FF6B6B) - Stop/delete actions
**Neutrals:**
- Background: #FFFFFF (light mode), #0F0F0F (dark mode)
- Surface: #F8F9FA (light), #1A1A1A (dark)
- Text Primary: #1A1A1A (light), #FFFFFF (dark)
- Text Secondary: #6C757D

### Typography
**Font Family:** SF Pro (iOS native)
**Scale:**
- Heading 1: 28pt, Bold
- Heading 2: 22pt, Semibold
- Heading 3: 18pt, Semibold
- Body: 16pt, Regular
- Caption: 14pt, Regular
- Small: 12pt, Regular

### Visual Design
**Icons:** Use Feather icons from @expo/vector-icons (no emojis)
- Microphone, TrendingUp, Calendar, User, Activity, Award, Settings

**Touchable Feedback:** All buttons show opacity change (0.7) on press

**FAB Specifications:**
- 64pt diameter circle
- Primary color background
- White microphone icon (24pt)
- Shadow: offset {width: 0, height: 2}, opacity: 0.10, radius: 2
- Positioned 16pt above tab bar, centered horizontally

**Cards:**
- Border radius: 12pt
- No drop shadows (use subtle border instead: 1pt, opacity 0.1)
- Padding: 16pt
- Spacing between cards: 12pt

### Critical Assets
1. **Fitness-themed avatars (3):** Athletic silhouette, dumbbell icon, runner figure - minimalist, monochromatic style
2. **Empty state illustrations:**
   - Dashboard: Dumbbell + speech bubble illustration (when no workouts)
   - History: Calendar with checkmarks (when no history)
3. **Exercise category icons:** Generate 6 icons for common exercise types (bench press, squat, deadlift, running, cycling, rowing) - line-art style, 32pt

### Accessibility
- Minimum touch target: 44pt × 44pt
- Color contrast ratio: 4.5:1 for text
- Voice input includes haptic feedback on start/stop
- All icons paired with text labels
- Support dynamic type scaling
- VoiceOver labels for all interactive elements