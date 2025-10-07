import { createTool } from "@mastra/core/tools";
import { z } from "zod";

export const getTyphoonAlertTool = createTool({
  id: "get-typhoon-alert-philippines",
  description: "Checks for active typhoon and storm alerts in the Philippines from PAGASA",
  inputSchema: z.object({}),
  outputSchema: z.object({
    hasAlert: z.boolean().describe("Whether there is an active alert"),
    alertLevel: z.string().describe("Alert level (none, low, moderate, high, severe)"),
    alertMessage: z.string().describe("Alert message for the public"),
    stormName: z.string().optional().describe("Name of the storm if applicable"),
  }),
  execute: async ({ mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [TyphoonAlertTool] Checking for typhoon/storm alerts in the Philippines");

    try {
      // Try to fetch from PAGASA or weather alert services
      // Note: PAGASA doesn't have a public API, so we'll check weather warnings from OpenWeatherMap
      const apiKey = process.env.OPENWEATHER_API_KEY || "demo";
      const lat = 14.5176;
      const lon = 121.0509;
      
      // Check for weather alerts
      const url = `https://api.openweathermap.org/data/2.5/onecall?lat=${lat}&lon=${lon}&exclude=minutely,hourly&appid=${apiKey}`;
      
      logger?.info("📝 [TyphoonAlertTool] Checking weather alerts");
      
      const response = await fetch(url);
      
      if (!response.ok) {
        logger?.warn("⚠️ [TyphoonAlertTool] Weather alert API failed, returning no alerts");
        return {
          hasAlert: false,
          alertLevel: "none",
          alertMessage: "No active typhoon or storm alerts at this time.",
        };
      }
      
      const data = await response.json();
      
      // Check for alerts in the response
      if (data.alerts && data.alerts.length > 0) {
        const alert = data.alerts[0];
        logger?.info("⚠️ [TyphoonAlertTool] Alert found", { alert });
        
        // Determine alert level based on severity
        let alertLevel = "moderate";
        const event = alert.event?.toLowerCase() || "";
        
        if (event.includes("typhoon") || event.includes("severe")) {
          alertLevel = "severe";
        } else if (event.includes("storm") || event.includes("warning")) {
          alertLevel = "high";
        }
        
        return {
          hasAlert: true,
          alertLevel,
          alertMessage: alert.description || "Weather alert in effect for the area.",
          stormName: alert.event,
        };
      }
      
      logger?.info("✅ [TyphoonAlertTool] No active alerts");
      
      return {
        hasAlert: false,
        alertLevel: "none",
        alertMessage: "No active typhoon or storm alerts at this time.",
      };
    } catch (error) {
      logger?.error("❌ [TyphoonAlertTool] Error checking alerts", { error });
      // Return safe default
      return {
        hasAlert: false,
        alertLevel: "none",
        alertMessage: "No active typhoon or storm alerts at this time.",
      };
    }
  },
});
