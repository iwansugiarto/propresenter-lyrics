// Windows only. By default Windows wakes a waiting thread on a ~15.6 ms grid, far too coarse to
// repeat a frame every 16.7 ms. Ask for 1 ms, and tell Windows 11 not to ignore that (or slow the
// process down) because this app has no visible window.

const koffi = require('koffi');

function useFineTimers() {
  koffi.load('winmm.dll').func('uint32_t __stdcall timeBeginPeriod(uint32_t ms)')(1);
  const k32 = koffi.load('kernel32.dll');
  koffi.struct('PROCESS_POWER_THROTTLING_STATE', { Version: 'uint32_t', ControlMask: 'uint32_t', StateMask: 'uint32_t' });
  const setInfo = k32.func('bool __stdcall SetProcessInformation(intptr_t process, int infoClass, const PROCESS_POWER_THROTTLING_STATE *info, uint32_t size)');
  const ProcessPowerThrottling = 4, EXECUTION_SPEED = 1, IGNORE_TIMER_RESOLUTION = 4, THIS_PROCESS = -1;
  const off = (mask) => setInfo(THIS_PROCESS, ProcessPowerThrottling, { Version: 1, ControlMask: mask, StateMask: 0 }, 12);
  if (!off(EXECUTION_SPEED | IGNORE_TIMER_RESOLUTION)) off(EXECUTION_SPEED);   // Windows 10 knows only the first
}

module.exports = { useFineTimers };
