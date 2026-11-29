import React from 'react';
import { motion } from 'motion/react';
import { MapPin, Layers, Navigation, Compass } from 'lucide-react';

const STEPS_DATA = [
  {
    num: 1,
    title: 'Enter Your Locations',
    desc: 'Enter your starting point and destination. Use Swap to reverse them if needed.',
    tag: 'Start and destination',
    Icon: MapPin,
  },
  {
    num: 2,
    title: 'Choose Your Route',
    desc: 'Compare available BMTC bus, Namma Metro, walking and combined journey options.',
    tag: 'Compare travel options',
    Icon: Layers,
  },
  {
    num: 3,
    title: 'Follow the Directions',
    desc: 'Review walking segments, transit stops, boarding points and transfers provided by your selected route.',
    tag: 'Step-by-step guidance',
    Icon: Navigation,
  },
  {
    num: 4,
    title: 'View Your Route',
    desc: 'Inspect your route on the map. Open Street View or Google Maps when you need additional visual guidance.',
    tag: 'Map and navigation',
    Icon: Compass,
  },
];

export const HowToUseSection: React.FC = () => {
  return (
    <section
      id="how-to-use"
      aria-labelledby="how-to-use-heading"
      className="w-full bg-slate-50/70 border-t border-slate-200 py-12 sm:py-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl mb-8"
        >
          <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider block mb-1">
            TRAVEL GUIDE
          </span>
          <h2
            id="how-to-use-heading"
            className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight"
          >
            Plan Your Journey in 4 Simple Steps
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-1.5 leading-relaxed">
            Enter your locations, compare available travel options, and follow your journey across Bengaluru.
          </p>
        </motion.div>

        {/* 4 Compact Numbered Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS_DATA.map(({ num, title, desc, tag, Icon }, idx) => (
            <motion.div
              key={num}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.34, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="nr-card-hover bg-white rounded-2xl border border-slate-200 hover:border-slate-300 hover:shadow-md p-5 shadow-2xs flex flex-col justify-between"
            >
              <div>
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-sm flex items-center justify-center mb-3.5">
                  {num}
                </div>
                <h3 className="font-bold text-slate-900 text-base mb-1.5">
                  {title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {desc}
                </p>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tag}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
