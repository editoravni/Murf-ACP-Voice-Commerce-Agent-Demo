import React from 'react';

interface VisualizerProps {
  inputVolume: number;
  outputVolume: number;
  isActive: boolean;
}

const Visualizer: React.FC<VisualizerProps> = ({ inputVolume, outputVolume, isActive }) => {
  // Combine volumes for a single reactive element, prioritizing output (AI talking) for the main glow
  // but showing input (User talking) as a core pulse.
  
  // Scales for CSS visualization
  const coreScale = 1 + (inputVolume * 1.5); // User talking affects inner core
  const glowScale = 1 + (outputVolume * 2); // AI talking affects outer glow
  
  const baseColor = isActive ? "rgb(168, 85, 247)" : "rgb(75, 85, 99)"; // Purple-500 vs Gray-600
  const glowColor = isActive ? "rgba(216, 180, 254, 0.6)" : "rgba(75, 85, 99, 0.2)"; // Purple-300

  return (
    <div className="relative flex items-center justify-center w-64 h-64">
      {/* Outer Glow Ring (AI Voice) */}
      <div 
        className="absolute rounded-full transition-all duration-75 ease-out"
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: glowColor,
          transform: `scale(${isActive ? glowScale : 1})`,
          opacity: isActive ? 0.4 : 0.1,
          filter: 'blur(20px)'
        }}
      />
      
      {/* Middle Ring */}
      <div 
        className="absolute rounded-full border-2 border-purple-500/30 transition-all duration-100 ease-linear"
        style={{
          width: '70%',
          height: '70%',
          transform: `scale(${isActive ? 1 + outputVolume : 1})`,
        }}
      />

      {/* Inner Core (User Voice) */}
      <div 
        className="relative z-10 w-24 h-24 rounded-full shadow-lg transition-all duration-75 ease-out flex items-center justify-center"
        style={{
          backgroundColor: baseColor,
          transform: `scale(${isActive ? coreScale : 1})`,
          boxShadow: `0 0 ${isActive ? 30 : 0}px ${baseColor}`
        }}
      >
        {!isActive && (
            <span className="text-white text-xs font-semibold">Ready</span>
        )}
        {isActive && (
             <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor">
             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
           </svg>
        )}
      </div>
    </div>
  );
};

export default Visualizer;
