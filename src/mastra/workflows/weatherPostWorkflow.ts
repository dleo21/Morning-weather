import { createWorkflow, createStep } from "../inngest";
import { z } from "zod";
import { getWeatherTool } from "../tools/weatherTool";
import { getTyphoonAlertTool } from "../tools/typhoonAlertTool";
import { postToFacebookTool } from "../tools/facebookPostTool";
import { RuntimeContext } from "@mastra/core/di";
import { generateText } from "ai";
import { openai } from "@ai-sdk/openai";

const runtimeContext = new RuntimeContext();

// Step 1: Fetch weather data
const fetchWeatherStep = createStep({
  id: "fetch-weather-data",
  description: "Fetch current weather data for Taguig, Philippines",
  inputSchema: z.object({}),
  outputSchema: z.object({
    temperature: z.number(),
    feelsLike: z.number(),
    humidity: z.number(),
    precipitation: z.number(),
    windSpeed: z.number(),
    windDirection: z.string(),
    weatherCondition: z.string(),
    weatherMain: z.string(),
  }),
  execute: async ({ mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🌤️ [Step 1] Fetching weather data for Taguig");

    const weatherData = await getWeatherTool.execute({
      context: {},
      runtimeContext,
      mastra,
    });

    logger?.info("✅ [Step 1] Weather data fetched successfully", { weatherData });
    return weatherData;
  },
});

// Step 2: Check for typhoon alerts
const checkTyphoonAlertsStep = createStep({
  id: "check-typhoon-alerts",
  description: "Check for active typhoon and storm alerts in the Philippines",
  inputSchema: z.object({
    temperature: z.number(),
    feelsLike: z.number(),
    humidity: z.number(),
    precipitation: z.number(),
    windSpeed: z.number(),
    windDirection: z.string(),
    weatherCondition: z.string(),
    weatherMain: z.string(),
  }),
  outputSchema: z.object({
    weatherData: z.object({
      temperature: z.number(),
      feelsLike: z.number(),
      humidity: z.number(),
      precipitation: z.number(),
      windSpeed: z.number(),
      windDirection: z.string(),
      weatherCondition: z.string(),
      weatherMain: z.string(),
    }),
    hasAlert: z.boolean(),
    alertLevel: z.string(),
    alertMessage: z.string(),
    stormName: z.string().optional(),
  }),
  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🌀 [Step 2] Checking for typhoon/storm alerts");

    const alertData = await getTyphoonAlertTool.execute({
      context: {},
      runtimeContext,
      mastra,
    });

    logger?.info("✅ [Step 2] Alert check completed", { alertData });
    return {
      weatherData: inputData,
      ...alertData,
    };
  },
});

// Step 3: Generate Facebook post
const generateFacebookPostStep = createStep({
  id: "generate-facebook-post",
  description: "Generate engaging Facebook post from weather data and alerts",
  inputSchema: z.object({
    weatherData: z.object({
      temperature: z.number(),
      feelsLike: z.number(),
      humidity: z.number(),
      precipitation: z.number(),
      windSpeed: z.number(),
      windDirection: z.string(),
      weatherCondition: z.string(),
      weatherMain: z.string(),
    }),
    hasAlert: z.boolean(),
    alertLevel: z.string(),
    alertMessage: z.string(),
    stormName: z.string().optional(),
  }),
  outputSchema: z.object({
    facebookPost: z.string(),
  }),
  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("📝 [Step 3] Generating Facebook post");

    const { weatherData, hasAlert, alertLevel, alertMessage, stormName } = inputData;

    // Create a detailed prompt for the agent
    const weatherInfo = `
Current Weather in Taguig, Philippines:
- Temperature: ${weatherData.temperature}°C (Feels like: ${weatherData.feelsLike}°C)
- Conditions: ${weatherData.weatherCondition}
- Humidity: ${weatherData.humidity}%
- Precipitation: ${weatherData.precipitation}mm
- Wind: ${weatherData.windSpeed} km/h from ${weatherData.windDirection}

Storm/Typhoon Alerts:
${hasAlert ? `⚠️ ALERT: ${stormName || "Weather Alert"} - ${alertMessage}` : "No active alerts"}

Please create an engaging Facebook post about today's weather forecast for the Taguig community.
`;

    logger?.info("📝 [Step 3] Generating Facebook post with OpenAI");

    const systemPrompt = `You are a friendly weather forecaster creating engaging Facebook posts for the Taguig, Philippines community.

Your task is to create a concise, clear, and informative Facebook post about the weather forecast that includes:
- A warm, friendly greeting appropriate for the time of day
- Temperature information (in Celsius)
- Weather conditions and precipitation details
- Wind speed and direction
- Any typhoon or storm alerts (if present)
- A helpful call to action reminding followers to stay safe or check updates

Style guidelines:
- Keep it conversational and engaging
- Use emojis sparingly but effectively (weather-related only)
- Make it suitable for a general audience
- Keep the post concise (under 300 words)
- Be clear and informative without being too technical
- If there are alerts, emphasize safety first

Format the post ready to copy and paste to Facebook.`;

    let text = "";
    
    try {
      const result = await generateText({
        model: openai("gpt-4o-mini"),
        system: systemPrompt,
        prompt: weatherInfo,
      });
      text = result.text;
      
      logger?.info("✅ [Step 3] Facebook post generated successfully");
      logger?.info("📱 [Facebook Post]", { post: text });
    } catch (error) {
      logger?.error("❌ [Step 3] Error generating Facebook post with OpenAI", { error });
      
      // Fallback post generation
      text = `Good day, Taguig! 🌤️

Today's weather: ${weatherData.temperature}°C (feels like ${weatherData.feelsLike}°C) with ${weatherData.weatherCondition}. 
Humidity at ${weatherData.humidity}%, winds from ${weatherData.windDirection} at ${weatherData.windSpeed} km/h.

${hasAlert ? `⚠️ Weather Alert: ${alertMessage}` : "No active typhoon or storm alerts at this time."}

Stay safe and have a great day! 💙

#TaguigWeather #StaySafe`;
      
      logger?.info("📱 [Step 3] Using fallback Facebook post", { post: text });
    }

    return {
      facebookPost: text,
    };
  },
});

// Step 4: Post to Facebook
const postToFacebookStep = createStep({
  id: "post-to-facebook",
  description: "Post the generated weather forecast to Facebook Page",
  inputSchema: z.object({
    facebookPost: z.string(),
  }),
  outputSchema: z.object({
    facebookPost: z.string(),
    posted: z.boolean(),
    postId: z.string().optional(),
    error: z.string().optional(),
  }),
  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    const { facebookPost } = inputData;
    
    logger?.info("📘 [Step 4] Posting to Facebook");

    const result = await postToFacebookTool.execute({
      context: { message: facebookPost },
      runtimeContext,
      mastra,
    });

    if (result.success) {
      logger?.info("✅ [Step 4] Successfully posted to Facebook", { postId: result.postId });
    } else {
      logger?.error("❌ [Step 4] Failed to post to Facebook", { error: result.error });
    }

    return {
      facebookPost,
      posted: result.success,
      postId: result.postId,
      error: result.error,
    };
  },
});

// Create the workflow
export const weatherPostWorkflow = createWorkflow({
  id: "weather-post-workflow",
  description: "Daily weather forecast Facebook post generator for Taguig, Philippines",
  inputSchema: z.object({}),
  outputSchema: z.object({
    facebookPost: z.string(),
    posted: z.boolean(),
    postId: z.string().optional(),
    error: z.string().optional(),
  }),
})
  .then(fetchWeatherStep)
  .then(checkTyphoonAlertsStep)
  .then(generateFacebookPostStep)
  .then(postToFacebookStep)
  .commit();
