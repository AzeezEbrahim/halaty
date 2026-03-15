"use client"

import { AnimatePresence, motion } from "motion/react"
import type React from "react"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

import { IconCompass, IconX } from "@tabler/icons-react"

export interface TourStep {
  content: React.ReactNode
  selectorId: string
  width?: number
  height?: number
  onClickWithinArea?: () => void
  position?: "top" | "bottom" | "left" | "right"
}

interface TourContextType {
  currentStep: number
  totalSteps: number
  nextStep: () => void
  previousStep: () => void
  endTour: () => void
  isActive: boolean
  startTour: () => void
  setSteps: (steps: TourStep[]) => void
  steps: TourStep[]
  isTourCompleted: boolean
  setIsTourCompleted: (completed: boolean) => void
}

interface TourProviderProps {
  children: React.ReactNode
  onComplete?: () => void
  onStart?: () => void
  className?: string
  isTourCompleted?: boolean
  labels?: {
    next?: string
    previous?: string
    finish?: string
  }
}

const TourContext = createContext<TourContextType | null>(null)

const PADDING = 12
const CONTENT_WIDTH = 300
const CONTENT_HEIGHT = 174
const MOBILE_BREAKPOINT = 768

function isMobileViewport() {
  if (typeof window === "undefined") return false
  return window.innerWidth < MOBILE_BREAKPOINT
}

function getElementPosition(id: string) {
  const element = document.getElementById(id)
  if (!element) return null
  element.scrollIntoView({ behavior: "smooth", block: "nearest" })
  const rect = element.getBoundingClientRect()
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
  }
}

function calculateContentPosition(
  elementPos: { top: number; left: number; width: number; height: number },
  position: "top" | "bottom" | "left" | "right" = "bottom",
  contentHeight: number = CONTENT_HEIGHT,
) {
  // On mobile: fixed card at top or bottom of screen (whichever is farther from the element)
  if (isMobileViewport()) {
    const width = Math.min(CONTENT_WIDTH, window.innerWidth - PADDING * 2)
    const elementCenter = elementPos.top + elementPos.height / 2
    const useTop = elementCenter > window.innerHeight / 2
    return {
      top: useTop ? PADDING : window.innerHeight - contentHeight - PADDING,
      left: (window.innerWidth - width) / 2,
      width,
    }
  }

  let left = elementPos.left
  let top = elementPos.top

  switch (position) {
    case "top":
      top = elementPos.top - contentHeight - PADDING
      left = elementPos.left + elementPos.width / 2 - CONTENT_WIDTH / 2
      break
    case "bottom":
      top = elementPos.top + elementPos.height + PADDING
      left = elementPos.left + elementPos.width / 2 - CONTENT_WIDTH / 2
      break
    case "left":
      left = elementPos.left - CONTENT_WIDTH - PADDING
      top = elementPos.top + elementPos.height / 2 - contentHeight / 2
      break
    case "right":
      left = elementPos.left + elementPos.width + PADDING
      top = elementPos.top + elementPos.height / 2 - contentHeight / 2
      break
  }

  // Clamp to viewport bounds
  const maxLeft = window.innerWidth - CONTENT_WIDTH - PADDING
  const maxTop = window.innerHeight - contentHeight - PADDING
  left = Math.max(PADDING, Math.min(left, maxLeft))
  top = Math.max(PADDING, Math.min(top, maxTop))

  return {
    top,
    left,
    width: CONTENT_WIDTH,
  }
}

export function TourProvider({
  children,
  onComplete,
  onStart,
  className,
  isTourCompleted = false,
  labels,
}: TourProviderProps) {
  const [steps, setSteps] = useState<TourStep[]>([])
  const [currentStep, setCurrentStep] = useState(-1)
  const [measuredHeight, setMeasuredHeight] = useState(CONTENT_HEIGHT)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [elementPosition, setElementPosition] = useState<{
    top: number
    left: number
    width: number
    height: number
  } | null>(null)
  const [isCompleted, setIsCompleted] = useState(isTourCompleted)

  const updateElementPosition = useCallback(() => {
    if (currentStep >= 0 && currentStep < steps.length) {
      const position = getElementPosition(steps[currentStep]?.selectorId ?? "")
      if (position) {
        setElementPosition(position)
      }
    }
  }, [currentStep, steps])

  useEffect(() => {
    if (currentStep < 0) return
    // Measure immediately, then re-measure after scroll/layout settles
    updateElementPosition()
    const t1 = setTimeout(updateElementPosition, 150)
    const t2 = setTimeout(updateElementPosition, 400)
    window.addEventListener("resize", updateElementPosition)
    window.addEventListener("scroll", updateElementPosition)

    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      window.removeEventListener("resize", updateElementPosition)
      window.removeEventListener("scroll", updateElementPosition)
    }
  }, [updateElementPosition, currentStep])

  // Measure actual popover height after render
  useEffect(() => {
    if (currentStep < 0 || !popoverRef.current) return
    const timer = setTimeout(() => {
      if (popoverRef.current) {
        setMeasuredHeight(popoverRef.current.offsetHeight)
      }
    }, 50)
    return () => clearTimeout(timer)
  }, [currentStep])

  const nextStep = useCallback(async () => {
    setCurrentStep((prev) => {
      if (prev >= steps.length - 1) {
        return -1
      }
      return prev + 1
    })

    if (currentStep === steps.length - 1) {
      setIsTourCompleted(true)
      onComplete?.()
    }
  }, [steps.length, onComplete, currentStep])

  const previousStep = useCallback(() => {
    setCurrentStep((prev) => (prev > 0 ? prev - 1 : prev))
  }, [])

  const endTour = useCallback(() => {
    setCurrentStep(-1)
  }, [])

  const startTour = useCallback(() => {
    if (isTourCompleted) {
      return
    }
    onStart?.()
    setCurrentStep(0)
  }, [isTourCompleted, onStart])

  const handleClick = useCallback(
    (e: MouseEvent) => {
      if (
        currentStep >= 0 &&
        elementPosition &&
        steps[currentStep]?.onClickWithinArea
      ) {
        const clickX = e.clientX + window.scrollX
        const clickY = e.clientY + window.scrollY

        const isWithinBounds =
          clickX >= elementPosition.left &&
          clickX <=
            elementPosition.left +
              (steps[currentStep]?.width || elementPosition.width) &&
          clickY >= elementPosition.top &&
          clickY <=
            elementPosition.top +
              (steps[currentStep]?.height || elementPosition.height)

        if (isWithinBounds) {
          steps[currentStep].onClickWithinArea?.()
        }
      }
    },
    [currentStep, elementPosition, steps],
  )

  useEffect(() => {
    window.addEventListener("click", handleClick)
    return () => {
      window.removeEventListener("click", handleClick)
    }
  }, [handleClick])

  const setIsTourCompleted = useCallback((completed: boolean) => {
    setIsCompleted(completed)
  }, [])

  return (
    <TourContext.Provider
      value={{
        currentStep,
        totalSteps: steps.length,
        nextStep,
        previousStep,
        endTour,
        isActive: currentStep >= 0,
        startTour,
        setSteps,
        steps,
        isTourCompleted: isCompleted,
        setIsTourCompleted,
      }}
    >
      {children}
      <AnimatePresence>
        {currentStep >= 0 && elementPosition && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] overflow-hidden bg-black/50"
              style={{
                clipPath: `polygon(
                  0% 0%,
                  0% 100%,
                  100% 100%,
                  100% 0%,

                  ${elementPosition.left}px 0%,
                  ${elementPosition.left}px ${elementPosition.top}px,
                  ${elementPosition.left + (steps[currentStep]?.width || elementPosition.width)}px ${elementPosition.top}px,
                  ${elementPosition.left + (steps[currentStep]?.width || elementPosition.width)}px ${elementPosition.top + (steps[currentStep]?.height || elementPosition.height)}px,
                  ${elementPosition.left}px ${elementPosition.top + (steps[currentStep]?.height || elementPosition.height)}px,
                  ${elementPosition.left}px 0%
                )`,
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{
                position: "fixed",
                top: elementPosition.top,
                left: elementPosition.left,
                width: steps[currentStep]?.width || elementPosition.width,
                height: steps[currentStep]?.height || elementPosition.height,
              }}
              className={cn("z-[101] rounded-md border-2 border-primary", className)}
            />

            <motion.div
              ref={popoverRef}
              initial={{ opacity: 0, y: 10 }}
              animate={{
                opacity: 1,
                y: 0,
                ...calculateContentPosition(
                  elementPosition,
                  steps[currentStep]?.position,
                  measuredHeight,
                ),
              }}
              transition={{
                duration: 0.3,
                ease: "easeOut",
              }}
              exit={{ opacity: 0, y: 10 }}
              style={{
                position: "fixed",
                zIndex: 1000,
              }}
              className="bg-background relative rounded-lg border p-4 shadow-lg min-h-[120px]"
            >
              <div className="absolute end-3 top-2 flex items-center gap-2">
                <span className="text-muted-foreground text-xs">
                  {currentStep + 1} / {steps.length}
                </span>
                <button
                  onClick={endTour}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Close tour"
                >
                  <IconX className="size-4" />
                </button>
              </div>
              <AnimatePresence mode="wait">
                <div>
                  <motion.div
                    key={`tour-content-${currentStep}`}
                    initial={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
                    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
                    className="overflow-hidden pt-4"
                    transition={{
                      duration: 0.2,
                      height: {
                        duration: 0.4,
                      },
                    }}
                  >
                    {steps[currentStep]?.content}
                  </motion.div>
                  <div className="mt-4 flex justify-between">
                    {currentStep > 0 && (
                      <Button
                        onClick={previousStep}
                        variant="ghost"
                        disabled={currentStep === 0}
                        className="text-sm"
                      >
                        {labels?.previous ?? "Previous"}
                      </Button>
                    )}
                    <Button
                      onClick={nextStep}
                      variant="ghost"
                      className={cn("text-sm", !currentStep && "ms-auto")}
                    >
                      {currentStep === steps.length - 1
                        ? (labels?.finish ?? "Finish")
                        : (labels?.next ?? "Next")}
                    </Button>
                  </div>
                </div>
              </AnimatePresence>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </TourContext.Provider>
  )
}

export function useTour() {
  const context = useContext(TourContext)
  if (!context) {
    throw new Error("useTour must be used within a TourProvider")
  }
  return context
}

export function TourAlertDialog({
  isOpen,
  setIsOpen,
  title = "Welcome to the Tour",
  description = "Take a quick tour to learn about the key features and functionality of this application.",
  startLabel = "Start Tour",
  skipLabel = "Skip Tour",
}: {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
  title?: string
  description?: string
  startLabel?: string
  skipLabel?: string
}) {
  const { startTour, steps, isTourCompleted, currentStep } = useTour()

  if (isTourCompleted || steps.length === 0 || currentStep > -1) {
    return null
  }

  const handleSkip = () => {
    setIsOpen(false)
  }

  return (
    <AlertDialog open={isOpen}>
      <AlertDialogContent className="max-w-md p-6">
        <AlertDialogHeader className="flex flex-col items-center justify-center">
          <div className="relative mb-4">
            <motion.div
              initial={{ scale: 0.7, filter: "blur(10px)" }}
              animate={{
                scale: 1,
                filter: "blur(0px)",
                y: [0, -8, 0],
                rotate: [0, 6, 0],
              }}
              transition={{
                duration: 0.4,
                ease: "easeOut",
                y: {
                  duration: 2.5,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "easeInOut",
                },
                rotate: {
                  duration: 3,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "easeInOut",
                },
              }}
            >
              <IconCompass className="size-24 stroke-1 text-primary" />
            </motion.div>
          </div>
          <AlertDialogTitle className="text-center text-xl font-medium">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground mt-2 text-center text-sm">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="mt-6 space-y-3">
          <Button onClick={startTour} className="w-full">
            {startLabel}
          </Button>
          <Button onClick={handleSkip} variant="ghost" className="w-full">
            {skipLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
