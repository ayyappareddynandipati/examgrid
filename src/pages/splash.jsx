import React from 'react';
// eslint-disable-next-line no-unused-vars -- used via <motion.*> JSX member tags
import { motion } from 'framer-motion';
import AppLogo from '../components/AppLogo';
import { APP_NAME, ORG_SUBTITLE } from '../config';
import './SplashPage.css';

const SplashPage = () => {
  return (
    <div className="splash-shell flex items-center justify-center min-h-screen bg-[#0b0d14] text-[#eef0f5] px-6">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm text-center"
      >
        <AppLogo size={72} className="mb-6" />

        <h1 className="text-2xl font-medium tracking-[-0.01em] text-[#eef0f5]">
          {APP_NAME}
        </h1>
        <p className="text-sm text-[#a3a9b8] mt-2">
          {ORG_SUBTITLE}
        </p>

        <div className="mt-8 h-1 bg-white/10 rounded-full overflow-hidden max-w-xs mx-auto">
          <motion.div
            className="h-full bg-[#3b82f6]"
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
      </motion.div>
    </div>
  );
};

export default SplashPage;
