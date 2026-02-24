import { motion } from 'framer-motion';

const PageTransition = ({ children, direction = 'forward' }) => {
  const variants = {
    initial: {
      x: direction === 'forward' ? '100%' : '-100%',
      opacity: 0,
    },
    animate: {
      x: 0,
      opacity: 1,
    },
    exit: {
      x: direction === 'forward' ? '-100%' : '100%',
      opacity: 0,
    },
  };

  return (
    <motion.div
      initial="initial"
      animate="animate"
      exit="exit"
      variants={variants}
      transition={{
        type: 'tween',
        duration: 0.25,
        ease: 'easeInOut',
      }}
      style={{ width: '100%', minHeight: '100vh' }}
    >
      {children}
    </motion.div>
  );
};

export default PageTransition;
