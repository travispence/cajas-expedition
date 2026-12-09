package org.cajas.expedition.tv;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;

import java.util.Arrays;
import java.util.function.Consumer;

import org.json.JSONArray;

final class GameController {
    private final Consumer<String> publish;
    private final float[] sticks = new float[4];
    private final float[] analogButtons = new float[16];
    private final boolean[] keys = new boolean[16];
    private Integer deviceId;
    private String deviceName;
    private String lastSnapshot = "null";

    GameController(Consumer<String> publish) {
        this.publish = publish;
    }

    void sendCurrent() {
        publish.accept(lastSnapshot);
    }

    boolean handleKey(KeyEvent event) {
        int button = switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_BUTTON_A -> 0;
            case KeyEvent.KEYCODE_BUTTON_B -> 1;
            case KeyEvent.KEYCODE_BUTTON_X -> 2;
            case KeyEvent.KEYCODE_BUTTON_Y -> 3;
            case KeyEvent.KEYCODE_BUTTON_L1 -> 4;
            case KeyEvent.KEYCODE_BUTTON_R1 -> 5;
            case KeyEvent.KEYCODE_BUTTON_L2 -> 6;
            case KeyEvent.KEYCODE_BUTTON_R2 -> 7;
            case KeyEvent.KEYCODE_BUTTON_SELECT -> 8;
            case KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_BUTTON_MODE -> 9;
            case KeyEvent.KEYCODE_BUTTON_THUMBL -> 10;
            case KeyEvent.KEYCODE_BUTTON_THUMBR -> 11;
            case KeyEvent.KEYCODE_DPAD_UP -> 12;
            case KeyEvent.KEYCODE_DPAD_DOWN -> 13;
            case KeyEvent.KEYCODE_DPAD_LEFT -> 14;
            case KeyEvent.KEYCODE_DPAD_RIGHT -> 15;
            case KeyEvent.KEYCODE_DPAD_CENTER -> 0;
            default -> -1;
        };
        if (button < 0 || (!KeyEvent.isGamepadButton(event.getKeyCode()) && !fromController(event))) {
            return false;
        }
        if (event.getAction() == KeyEvent.ACTION_DOWN || event.getAction() == KeyEvent.ACTION_UP) {
            if (selectDevice(event.getDeviceId(), event.getDevice())) {
                keys[button] = event.getAction() == KeyEvent.ACTION_DOWN && !event.isCanceled();
                update();
            }
        }
        return true;
    }

    boolean handleMotion(MotionEvent event) {
        if (!event.isFromSource(InputDevice.SOURCE_JOYSTICK) || event.getActionMasked() != MotionEvent.ACTION_MOVE) {
            return false;
        }
        InputDevice device = event.getDevice();
        if (!selectDevice(event.getDeviceId(), device)) return true;
        sticks[0] = axis(event, MotionEvent.AXIS_X);
        sticks[1] = axis(event, MotionEvent.AXIS_Y);
        int rightX = axisAvailable(event, MotionEvent.AXIS_Z) ? MotionEvent.AXIS_Z : MotionEvent.AXIS_RX;
        int rightY = axisAvailable(event, MotionEvent.AXIS_RZ) ? MotionEvent.AXIS_RZ : MotionEvent.AXIS_RY;
        sticks[2] = axis(event, rightX);
        sticks[3] = axis(event, rightY);
        analogButtons[6] = Math.max(0, Math.max(axis(event, MotionEvent.AXIS_LTRIGGER), axis(event, MotionEvent.AXIS_BRAKE)));
        analogButtons[7] = Math.max(0, Math.max(axis(event, MotionEvent.AXIS_RTRIGGER), axis(event, MotionEvent.AXIS_GAS)));
        float hatX = axis(event, MotionEvent.AXIS_HAT_X);
        float hatY = axis(event, MotionEvent.AXIS_HAT_Y);
        analogButtons[12] = hatY < -.5f ? 1 : 0;
        analogButtons[13] = hatY > .5f ? 1 : 0;
        analogButtons[14] = hatX < -.5f ? 1 : 0;
        analogButtons[15] = hatX > .5f ? 1 : 0;
        update();
        return true;
    }

    private static boolean fromController(KeyEvent event) {
        InputDevice device = event.getDevice();
        return event.isFromSource(InputDevice.SOURCE_GAMEPAD)
            || (device != null && (device.supportsSource(InputDevice.SOURCE_GAMEPAD)
            || device.supportsSource(InputDevice.SOURCE_JOYSTICK)));
    }

    private static boolean axisAvailable(MotionEvent event, int axis) {
        InputDevice device = event.getDevice();
        return device != null && device.getMotionRange(axis, event.getSource()) != null;
    }

    private static float axis(MotionEvent event, int axis) {
        float value = event.getAxisValue(axis);
        return Float.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
    }

    private boolean selectDevice(int id, InputDevice device) {
        if (deviceId != null) return deviceId == id;
        deviceId = id;
        deviceName = device != null && !device.isVirtual() ? device.getName() : "Android game controller";
        return true;
    }

    private void update() {
        JSONArray axes = new JSONArray();
        for (float stick : sticks) axes.put(Float.valueOf(Math.round(stick * 1000) / 1000f));
        JSONArray buttons = new JSONArray();
        for (int i = 0; i < keys.length; i++) {
            buttons.put(Float.valueOf(keys[i] ? 1f : Math.round(analogButtons[i] * 1000) / 1000f));
        }
        String snapshot = "{index:" + Math.max(0, deviceId) + ",id:"
            + org.json.JSONObject.quote(deviceName)
            + ",mapping:'standard',connected:true,axes:" + axes + ",buttons:" + buttons + "}";
        if (!snapshot.equals(lastSnapshot)) {
            lastSnapshot = snapshot;
            sendCurrent();
        }
    }

    void removeDevice(int id) {
        if (deviceId != null && deviceId == id) reset();
    }

    void reset() {
        if (deviceId == null) return;
        deviceId = null;
        Arrays.fill(sticks, 0);
        Arrays.fill(analogButtons, 0);
        Arrays.fill(keys, false);
        lastSnapshot = "null";
        sendCurrent();
    }
}
