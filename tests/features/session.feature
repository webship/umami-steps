Feature: Signing in to the web analytics, and its users
  As the keeper of a society's website statistics
  I want to sign in and out, refuse a wrong password, and give a helper view-only access
  So that only the people I choose see the statistics

  Scenario: The admin signs in and out
    Given I am signed in to the web analytics as its admin
    Then the web analytics' sign-in should be kept safe for its scheme
    And the web analytics should offer "Add website"
    When I sign out of the web analytics
    Then I should be signed out of the web analytics
    And the web analytics should make no outside requests

  Scenario: A wrong password is refused
    Then the web analytics should refuse "admin" with a wrong password

  Scenario: A view-only user sees the websites and may not add one
    Given I am signed in to the web analytics as its admin
    And the web analytics has a user "plot-keeper" with the role "View only"
    Then the web analytics should list the user "plot-keeper" as "View only"
    When I sign out of the web analytics
    And I am signed in to the web analytics as "plot-keeper"
    Then the web analytics should not offer "Add website"
