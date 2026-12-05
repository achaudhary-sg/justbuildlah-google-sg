import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import type { CommentAnalysisResult } from '../../src/types/vidipulse.ts';

export async function analyzeVideoComments(params: {
  videoTitle: string;
  videoDescription: string;
  comments: Array<{ id: string; author: string; text: string; likeCount: number }>;
}): Promise<CommentAnalysisResult> {
  const ai = getGeminiClient();
  const compactComments = params.comments.slice(0, 30).map((c) => ({
    id: c.id,
    author: c.author,
    likes: c.likeCount,
    text: c.text.slice(0, 400),
  }));

  const response = await ai.models.generateContent({
    model: MODEL_CONFIG.GEMINI_MODEL_TEXT,
    contents: `Analyze the following video comments and extract audience intelligence, creative scene requests that can be turned into AI video continuations, and tailored creator replies.

Video Title: ${params.videoTitle}
Video Description: ${params.videoDescription.slice(0, 800)}

Comments JSON:
${JSON.stringify(compactComments)}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallSummary: {
            type: Type.STRING,
            description: '2-sentence editorial summary of audience reaction.',
          },
          sentimentBreakdown: {
            type: Type.OBJECT,
            properties: {
              positive: { type: Type.INTEGER },
              curious: { type: Type.INTEGER },
              critical: { type: Type.INTEGER },
              creativeRequests: { type: Type.INTEGER },
            },
            required: ['positive', 'curious', 'critical', 'creativeRequests'],
          },
          topThemes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                theme: { type: Type.STRING },
                count: { type: Type.INTEGER },
                takeaway: { type: Type.STRING },
              },
              required: ['theme', 'count', 'takeaway'],
            },
          },
          videoSceneIdeas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sourceCommentId: { type: Type.STRING },
                author: { type: Type.STRING },
                commentExcerpt: { type: Type.STRING },
                hookTitle: { type: Type.STRING },
                suggestedVideoPrompt: { type: Type.STRING },
              },
              required: ['sourceCommentId', 'author', 'commentExcerpt', 'hookTitle', 'suggestedVideoPrompt'],
            },
          },
          suggestedCreatorReplies: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                commentId: { type: Type.STRING },
                replyText: { type: Type.STRING },
                tone: { type: Type.STRING },
              },
              required: ['commentId', 'replyText', 'tone'],
            },
          },
        },
        required: [
          'overallSummary',
          'sentimentBreakdown',
          'topThemes',
          'videoSceneIdeas',
          'suggestedCreatorReplies',
        ],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw) as CommentAnalysisResult;
}

export async function draftCreatorReply(params: {
  videoTitle: string;
  commentAuthor: string;
  commentText: string;
  tone: 'friendly' | 'witty' | 'technical' | 'video_tease';
}): Promise<{ replyText: string; videoPromptSuggestion: string }> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: MODEL_CONFIG.GEMINI_MODEL_TEXT,
    contents: `Draft a creator reply to a viewer's comment and a matching AI video scene prompt inspired by it.
Video Title: ${params.videoTitle}
Commenter: ${params.commentAuthor}
Comment: "${params.commentText}"
Desired Reply Tone: ${params.tone}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          replyText: {
            type: Type.STRING,
            description: 'Concise, authentic creator reply ready to post on YouTube.',
          },
          videoPromptSuggestion: {
            type: Type.STRING,
            description: 'A 1-sentence visual prompt to generate an AI video clip responding to this comment.',
          },
        },
        required: ['replyText', 'videoPromptSuggestion'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw) as { replyText: string; videoPromptSuggestion: string };
}
