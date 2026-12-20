"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

export default function IntroAnimation() {
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("eclat-intro")) {
      setDone(true);
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      sessionStorage.setItem("eclat-intro", "1");
      setDone(true);
      return;
    }
    setShow(true);
    const t = setTimeout(() => {
      setShow(false);
      sessionStorage.setItem("eclat-intro", "1");
      setTimeout(() => setDone(true), 800);
    }, 4000);
    return () => clearTimeout(t);
  }, []);

  if (done) return null;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          style={{ background: "#F5F0E6" }}
        >
          {/* Cloud layers */}
          <motion.div
            className="absolute inset-0 overflow-hidden"
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ delay: 2.5, duration: 1.5 }}
          >
            <motion.div
              className="absolute top-0 left-0 w-[60%] h-full"
              style={{
                background:
                  "radial-gradient(ellipse at 70% 50%, rgba(182,168,148,0.4) 0%, rgba(245,240,230,0.1) 60%, transparent 80%)",
              }}
              initial={{ x: 0 }}
              animate={{ x: "-60%" }}
              transition={{ delay: 1, duration: 2, ease: "easeInOut" }}
            />
            <motion.div
              className="absolute top-0 right-0 w-[60%] h-full"
              style={{
                background:
                  "radial-gradient(ellipse at 30% 50%, rgba(182,168,148,0.4) 0%, rgba(245,240,230,0.1) 60%, transparent 80%)",
              }}
              initial={{ x: 0 }}
              animate={{ x: "60%" }}
              transition={{ delay: 1, duration: 2, ease: "easeInOut" }}
            />
            <motion.div
              className="absolute top-0 left-[20%] w-[60%] h-[40%]"
              style={{
                background:
                  "radial-gradient(ellipse at 50% 80%, rgba(182,168,148,0.3) 0%, transparent 70%)",
              }}
              initial={{ y: 0 }}
              animate={{ y: "-100%" }}
              transition={{ delay: 1.2, duration: 2, ease: "easeInOut" }}
            />
            <motion.div
              className="absolute bottom-0 left-[20%] w-[60%] h-[40%]"
              style={{
                background:
                  "radial-gradient(ellipse at 50% 20%, rgba(182,168,148,0.3) 0%, transparent 70%)",
              }}
              initial={{ y: 0 }}
              animate={{ y: "100%" }}
              transition={{ delay: 1.2, duration: 2, ease: "easeInOut" }}
            />
          </motion.div>

          {/* Logo emblem */}
          <motion.div
            className="relative flex flex-col items-center"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1.5, duration: 1 }}
          >
            <div
              className="w-48 h-48 md:w-56 md:h-56 rounded-full flex items-center justify-center"
              style={{ border: "1px solid #C6A76A" }}
            >
              <span
                className="text-4xl md:text-5xl tracking-[0.3em] font-[family-name:var(--font-serif)]"
                style={{ color: "#292D20", fontWeight: 400 }}
              >
                ÉCLAT
              </span>
            </div>
            <motion.p
              className="mt-6 text-sm tracking-[0.25em] uppercase font-[family-name:var(--font-sans)]"
              style={{ color: "#B6A894" }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 2.2, duration: 0.8 }}
            >
              A scent of every event.
            </motion.p>
          </motion.div>

          {/* Skip button */}
          <button
            onClick={() => {
              setShow(false);
              sessionStorage.setItem("eclat-intro", "1");
              setTimeout(() => setDone(true), 800);
            }}
            className="absolute bottom-8 right-8 text-xs tracking-[0.2em] uppercase cursor-pointer bg-transparent border-none"
            style={{ color: "#B6A894" }}
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
