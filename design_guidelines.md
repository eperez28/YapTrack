# YapTrack Design Guidelines

## Architecture Decisions

### Authentication
**Auth Required** - Persistent workout data and user accounts.

**Implementation:**
- SSO with Apple Sign-In (iOS) and Google Sign-In
- Mock auth flow with local state in prototype
- Login/signup screens with privacy policy & terms placeholder links
- Profile screen includes:
  - User avatar (generate 3 minimalist fitness-themed preset avatars)
  - Display name field
  - Log out with confirmation alert
  - Settings > Account > Delete account (double confirmation)

### Navigation Architecture
**Tab Navigation** (4 tabs + floating action button)

**Tabs:**
1. **Dashboard** - Workout summary, recent activity, weekly overview
2. **History** - Chronological workout log
3. **Stats** - Progress charts and insights
4. **Profile** - Settings, preferences, account

**Floating Action Button:**
- Center-bottom above tab bar
- Primary action: "Log Workout" (microphone icon)
- Opens voice recording modal

### Screen Specifications

#### 1. Dashboard Screen
**Purpose:** Quick overview of recent workouts and progress

**Layout:**
- Transparent header with greeting text (left), settings icon (right)
- Root: ScrollView, safe area insets (top: insets.top + Spacing.xl, bottom: tabBarHeight + Spacing.xl)
- Content sections with generous vertical spacing:
  - Today's summary card (minimal stats: duration, exercises)
  - Weekly minimalist bar chart
  - Recent workouts (last 3-5) as clean cards
  - Empty state: Simple illustration with encouraging text

**Components:** Minimal stat cards, ultra-clean bar chart, workout cards with generous padding

#### 2. Voice Input Modal
**Purpose:** Voice workout capture with live transcription

**Layout:**
- Native modal (full screen)
- Header: "Log Workout" title, close icon (top-left)
- Main: Centered animated microphone with circular progress indicator
- Bottom: Live transcription in scrolling container with fade edges
- Footer: "Stop Recording" (primary), "Cancel" (text-only)

**Interaction:**
- Auto-start recording on modal open
- Smooth microphone pulse animation during recording
- Transcription appears with fade-in animation
- AI processing with elegant loading state

**Components:** Animated circular microphone, subtle waveform, scrolling text with gradient mask

#### 3. Workout Confirmation Screen
**Purpose:** Review and edit AI-parsed workout

**Layout:**
- Default header with "Confirm Workout" title, back (left), "Save" (right)
- Root: ScrollView, safe area insets (top: Spacing.xl, bottom: insets.bottom + Spacing.xl)
- Content: Spacious form with generous input field padding
  - Exercise name (larger font)
  - Sets/Reps or Distance/Time
  - Weight (conditional)
  - Notes field (multiline)
- Save/Cancel in header

**Components:** Clean form inputs with underline focus states, subtle segmented control

#### 4. History Screen
**Purpose:** Browse all workouts chronologically

**Layout:**
- Default header with "History" title, filter icon (right), search bar
- Root: FlatList, safe area insets (top: Spacing.xl, bottom: tabBarHeight + Spacing.xl)
- Content: Minimal workout cards grouped by date with elegant typography

**Components:** Search bar (rounded, light background), date headers (subtle, spaced), swipeable cards

#### 5. Stats Screen
**Purpose:** Workout trends and personal records

**Layout:**
- Transparent header with "Stats" title, date picker (right)
- Root: ScrollView, safe area insets (top: insets.top + Spacing.xl, bottom: tabBarHeight + Spacing.xl)
- Content with ample spacing:
  - Time selector (subtle pill-style tabs)
  - Key metrics (3 minimal stat cards)
  - Clean line charts with muted gridlines
  - Personal records list

**Components:** Pill-shaped tab selector, minimal charts with smooth animations, PR cards with subtle icons

#### 6. Profile Screen
**Purpose:** Account and preferences management

**Layout:**
- Default header with "Profile" title
- Root: ScrollView, safe area insets (top: Spacing.xl, bottom: tabBarHeight + Spacing.xl)
- Content with generous spacing:
  - User card (avatar, name, minimal edit icon)
  - Preferences (subtle toggles)
  - Settings list (clean rows with dividers)
  - Log out (bottom, subtle red)

**Components:** Circular avatar, minimal toggles, clean list items with chevrons

## Design System

### Color Palette (Refined & Muted)
**Primary:** Slate Blue (#5B7C99) - Calm, sophisticated
**Accent:** Sage Green (#8FAA92) - Success, subtle energy
**Destructive:** Muted Coral (#D17A7A) - Delete/stop actions
**Neutrals:**
- Background: #FAFBFC (light), #0A0A0A (dark)
- Surface: #FFFFFF (light), #151515 (dark)
- Border: #E8EAED (light), #2A2A2A (dark)
- Text Primary: #1F2937 (light), #F9FAFB (dark)
- Text Secondary: #6B7280 (light), #9CA3AF (dark)
- Text Tertiary: #9CA3AF (light), #6B7280 (dark)

### Typography (Elegant & Refined)
**Font:** SF Pro Display (headings), SF Pro Text (body)
**Scale:**
- Large Title: 32pt, Light
- Title 1: 26pt, Semibold
- Title 2: 20pt, Semibold
- Body: 16pt, Regular
- Callout: 15pt, Regular
- Caption: 13pt, Regular
- Letter spacing: -0.5% for titles, 0% for body

### Spacing System
**Scale:** 4pt base unit
- xs: 4pt
- sm: 8pt
- md: 16pt
- lg: 24pt
- xl: 32pt
- xxl: 48pt

**White Space Philosophy:**
- Generous padding within cards (md to lg)
- Ample vertical spacing between sections (xl to xxl)
- Breathable line height (1.5 for body, 1.3 for headings)

### Visual Design Principles

**Clean Lines:**
- Border radius: 16pt for cards, 12pt for inputs, 24pt for buttons
- 1pt borders with low opacity (#E8EAED or rgba(255,255,255,0.08))
- No unnecessary dividers (use spacing instead)

**Subtle Shadows (Use Sparingly):**
- Cards: shadowOffset {width: 0, height: 1}, opacity: 0.03, radius: 8
- FAB only: shadowOffset {width: 0, height: 2}, opacity: 0.10, radius: 2
- Modals: shadowOffset {width: 0, height: 4}, opacity: 0.06, radius: 12
- Never use shadows on flat UI elements

**Touchable Feedback:**
- Opacity reduction to 0.65 on press
- Scale animation (0.98) for buttons on press
- Subtle background color change for list items

**FAB Specifications:**
- 64pt diameter
- Primary color background with subtle gradient
- White microphone icon (26pt)
- Positioned 20pt above tab bar, centered
- Shadow as specified above

**Animations (Smooth & Subtle):**
- Default duration: 250ms
- Easing: ease-in-out
- Modal presentations: slide with fade
- Chart loading: progressive reveal (left to right)
- Microphone: gentle scale pulse (0.95-1.05)

**Icons:**
- Feather icon set from @expo/vector-icons
- Standard size: 24pt
- Small size: 20pt
- Always monochromatic (match text color or use muted primary)
- Thin stroke weight (1.5pt)

### Critical Assets
1. **Minimalist Avatars (3):** Abstract geometric fitness figures - simple shapes, muted brand colors, transparent backgrounds
2. **Empty State Illustrations (2):**
   - Dashboard: Simplified dumbbell outline with dotted speech bubble
   - History: Minimal calendar grid with single checkmark
   - Style: Line art, single color, maximum 3 shapes per illustration
3. **Exercise Icons (6):** Ultra-minimal line icons for bench press, squat, deadlift, running, cycling, rowing - 1.5pt stroke, 32pt size

### Component Specifications

**Cards:**
- Background: Surface color
- Border: 1pt, Border color
- Border radius: 16pt
- Padding: lg (24pt)
- Margin bottom: md (16pt)
- Shadow: Subtle (see above)

**Buttons:**
- Primary: Primary color fill, white text, 12pt radius, md padding
- Secondary: Border only, primary text, 12pt radius, md padding
- Text: No background, primary text, md padding
- Minimum height: 48pt

**Form Inputs:**
- Background: Surface color
- Border bottom: 1pt, Border color
- Focus state: Border bottom 2pt, Primary color
- Padding: md (16pt)
- Minimum height: 52pt

**Tab Bar:**
- Background: Surface with slight blur effect
- Height: 56pt + safe area
- Icon size: 24pt
- Selected: Primary color
- Unselected: Text tertiary
- Label: Caption size

### Accessibility
- Touch targets: minimum 44pt × 44pt
- Text contrast: 4.5:1 minimum
- Haptic feedback on FAB press and recording stop
- VoiceOver labels for all interactive elements
- Support dynamic type (scale gracefully up to 200%)
- Reduce motion preference respected (disable animations)