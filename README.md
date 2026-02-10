# Lottery Number Game

A simple React.js application for a random number lottery game.

## Features

- **Start Game**: Begin a new lottery game with numbers 1-90
- **Pick Number**: Randomly select a number from available numbers (without replacement)
- **End Game**: End the current game session
- **Visualization**: Display all picked numbers in a grid layout
- **Highlight**: The last picked number is highlighted for better visibility

## Installation

1. Install dependencies:
```bash
npm install
```

## Running the Application

Start the development server:
```bash
npm run dev
```

The application will be available at `http://localhost:5173` (or the port shown in the terminal).

## Building for Production

Build the application:
```bash
npm run build
```

Preview the production build:
```bash
npm run preview
```

## How to Play

1. Click **"Start Game"** to begin
2. Click **"Pick Number"** to randomly select a number (1-90)
3. Numbers are eliminated once picked (no duplicates)
4. View all picked numbers in the grid below
5. Click **"End Game"** when finished
6. Click **"Start New Game"** to play again

## Game Rules

- Numbers range from 1 to 90
- Each number can only be picked once
- Once all 90 numbers are picked, no more picks are allowed
- The game must be ended before starting a new one
