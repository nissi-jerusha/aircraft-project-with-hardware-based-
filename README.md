# MOTION STRIKE – 3D Fighter Combat

A browser-based 3D fighter aircraft combat & space flight game built with **React**, **TypeScript**, and **Three.js**, controlled by a physical **ESP32-C3 SuperMini + MPU6050** flight controller over the **Web Serial API** (with full keyboard fallback).

## 1. Prerequisites
- **Node.js** 18+
- **Google Chrome** or **Microsoft Edge** (desktop) for Web Serial API support
- Hardware (optional for testing):
  - ESP32-C3 SuperMini
  - MPU6050 6-axis accelerometer/gyroscope
  - Tactile push button
  - USB-C data cable

## 2. Install & Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000` in **Chrome** or **Edge**.

## 3. Hardware Wiring (ESP32-C3 SuperMini + MPU6050)
- **MPU6050 VCC** → `3.3V`
- **MPU6050 GND** → `GND`
- **MPU6050 SDA** → `GPIO 8`
- **MPU6050 SCL** → `GPIO 9`
- **Push Button** → between `GPIO 4` and `GND` (uses internal pull-up)

Flash the Arduino sketch shown inside the in-game **Connect ESP32-C3 → ESP32-C3 + MPU6050 Wiring & Sketch** tab at **115200 baud**. Expected serial line format:
```text
PITCH:12.5,ROLL:-25.0,YAW:3.2,FIRE:0
```

## 4. Connecting the Controller in the Browser
1. Plug the ESP32-C3 into your laptop via USB.
2. Click **Connect ESP32-C3** in the main menu or HUD.
3. Click **Connect Serial Port** and choose the ESP32-C3 COM/tty port in Chrome/Edge.
4. Hold the controller in your comfortable neutral pose and click **Calibrate Neutral**.
5. Adjust **Input Deadband**, **Motion Smoothing**, **Full Deflection Angle**, and **Cannon Fire Rate** as needed.

## 5. Touchpad / Mouse + Keyboard Controls (Default Mode)
- **Touchpad / Mouse Move Left / Right**: Turn, bank, and steer left / right
- **Touchpad / Mouse Move Up / Down**: Climb vertically upward / descend downward
- `Space`: Shoot 20mm Vulcan cannon
- `Enter`: Activate temporary afterburner speed boost
- `C`: Switch between Third-Person Chase and Cockpit camera
- `R`: Recenter / neutralize steering
- `Esc` / `P`: Pause / Resume

## 6. Features
- **Dynamic Time-of-Day Cycle**: Continuous transitions through Morning Sunrise, Bright Afternoon, Golden Evening, Sunset, and Starlit Night.
- **Living 3D Metropolis**: Skyscrapers, residential neighborhoods, coastal suspension bridges, moving traffic, walking pedestrians, parks, university campus & floodlit stadium, and multicultural landmarks.
- **Earth-to-Outer-Space Transition**: Climb past the upper atmosphere (`↑` + `Space`) into orbital space overlooking curved Earth, atmospheric blue rim glow, stars, Moon, Milky Way, and distant planets.
- **Modes & Difficulties**: Choose **Combat Mission** (`Beginner`, `Intermediate`, `Advanced`) or **Free Flight**.
