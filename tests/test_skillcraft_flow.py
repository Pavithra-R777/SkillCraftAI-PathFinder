import { test, expect } from '@playwright/test';

test.describe('SkillCraft AI Full-Stack Application Flow', () => {
  test('Complete flow: Register, Recommendation, Roadmap, Skip, Quiz, Analytics', async ({ page }) => {
    // 1. Visit App
    await page.goto('http://localhost:3000');

    // 2. Register new user
    await page.click('[data-testid="auth-mode-register-tab"]');
    const randomEmail = `learner_${Date.now()}@example.com`;
    await page.fill('[data-testid="auth-name-input"]', 'Test Learner');
    await page.fill('[data-testid="auth-email-input"]', randomEmail);
    await page.fill('[data-testid="auth-password-input"]', 'password123');
    await page.click('[data-testid="auth-submit-btn"]');

    // 3. Verify dashboard loads
    await expect(page.locator('[data-testid="dashboard-view"]')).toBeVisible({ timeout: 10000 });

    // 4. Navigate to Profile/Skills and update
    await page.click('[data-testid="nav-tab-profile"]');
    await expect(page.locator('[data-testid="profile-view"]')).toBeVisible();
    await page.fill('[data-testid="profile-goal-input"]', 'Master Artificial Intelligence and Python Machine Learning');
    await page.click('[data-testid="save-profile-btn"]');

    // 5. Verify it navigated to Roadmap after update
    await expect(page.locator('[data-testid="roadmap-view"]')).toBeVisible({ timeout: 10000 });

    // 6. Browse all 20 paths
    await page.click('[data-testid="nav-tab-browse"]');
    await expect(page.locator('[data-testid="browse-view"]')).toBeVisible();
    // Activate another path
    await page.click('[data-testid="activate-path-btn-path-2"]');

    // 7. Go back to Roadmap and test course skip
    await page.click('[data-testid="nav-tab-roadmap"]');
    await expect(page.locator('[data-testid="skip-btn-ai1"]')).toBeVisible();
    await page.click('[data-testid="skip-btn-ai1"]');
    await expect(page.locator('[data-testid="badge-skipped-ai1"]')).toBeVisible();

    // 8. Open quiz on next course
    await page.click('[data-testid="quiz-btn-ai2"]');
    await expect(page.locator('[data-testid="quiz-modal"]')).toBeVisible();
    
    // Answer quiz questions (select first option for each)
    await page.click('[data-testid="quiz-q0-opt-0"]');
    await page.click('[data-testid="quiz-q1-opt-0"]');
    await page.click('[data-testid="quiz-q2-opt-0"]');
    await page.click('[data-testid="submit-quiz-btn"]');

    // Close modal or check result
    await page.click('[data-testid="close-quiz-result-btn"]');

    // 9. Verify Dashboard analytics update
    await page.click('[data-testid="nav-tab-dashboard"]');
    await expect(page.locator('[data-testid="stat-progress-pct"]')).toBeVisible();
  });
});
