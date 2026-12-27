Feature: What I saved under an older version still opens, and what a newer version saved is kept
  The application was updated since I saved my views. I do nothing: a view
  saved under an older data format is brought forward when it is loaded,
  and shows as I left it. And when my views were saved by a NEWER version
  than the one I am looking at — after a rollback, say — they are not
  guessed at and never written over: the page shows the team's layout,
  says why, and my own views cannot be changed here.

  Scenario: A view I saved under data format 1 opens as I left it
    # Back then the status badge's widget was called "run-badge"; today nothing but the upgrade knows that name.
    Given my saved views are from data format 1
    When I open the address "/demo/runs/123456"
    And the server has had time to answer
    Then the page uses the "badge-first" view, which is "Only yours"
    And the page has 2 cells
    And the status badge reads "Status: Failed"
    And no widget has crashed
    And the page shows no warnings
    # What the application holds now is today's format: the next save stores it that way.
    And the state JSON contains '"badge-first"'
    And the state JSON does not contain "run-badge"

  Scenario: A choice saved for a page the application no longer has does no harm
    # The document of format 1 chose a view of the "overview" page, which is gone since: the choice is nobody's.
    Given my saved views are from data format 1
    When I open the "settings" page
    Then the page uses the "default" view, which is "For everyone"
    And no widget has crashed

  Scenario: Views saved by a newer version are kept, not applied and not overwritten
    Given my saved views were saved by a newer version of the application
    When I open the "settings" page
    Then the page uses the "default" view, which is "For everyone"
    And the page says my own views were not applied: "saved by a newer version of the application"
    And the page cannot be edited because "Saved by a newer version of the application"
    # Choosing a view would write my views, and going back would take from them: neither is offered.
    And the bar only says which view it is: "default"
    And the way back to the original is not offered
    And the state JSON contains '"view": "from-the-future"'
    # The shared page is another document: without my overlay it is edited as ever.
    When I disable the user overlay
    Then the page can be edited
    # My own version is not, from here either: behind the arrow it says why.
    And customizing for "Only me" is explained as "Saved by a newer version of the application"
