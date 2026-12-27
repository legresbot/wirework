Feature: A personal view stays within what the page gives me
  My own view arranges the widgets of the page: other places, fewer of
  them, my own titles. It brings none of its own. A view that does — one
  written by hand into what is stored, or sent to me as a file — could put
  a control over a value the page only shows, or hold a button that only
  another role is given (doc/ADR/0019-security.md). Such a widget is not
  shown: its place says so, the rest of the view works, and I take it out
  with Customize. A file with one is not imported at all.

  Scenario: A control put over the session's roles is not shown, and I can take it out
    # The page shows the roles in an echo, inside the card "Session on a CSS grid".
    Given my saved views are:
      """
      {
        "pages": {
          "flexlayout": {
            "view": "mine",
            "templates": {
              "mine": {
                "engine": "flex-rows",
                "rows": [
                  {
                    "cells": [
                      { "id": "roles", "widget": "antd-multi-select", "model": "widgets.flexlayout.sessionRoles", "template": "default" }
                    ]
                  },
                  {
                    "cells": [
                      { "id": "card-session", "widget": "antd-card", "model": "widgets.flexlayout.session", "template": "default" }
                    ]
                  }
                ]
              }
            },
            "cells": { "roles": { "settings": { "default": { "options": [{ "value": "admin" }] } } } }
          }
        }
      }
      """
    When I open the "flexlayout" page
    And the server has had time to answer
    Then the page uses the "mine" view, which is "Only yours"
    And the cell "roles" shows the problem "in your own version only"
    And the container "card-session" holds the cells "label-session-name, tag-session-title, echo-session-roles"
    When I edit the page
    And I remove the cell "roles"
    And I save the page
    Then the page has 1 cell

  Scenario: The same inside a card of the page
    Given my saved views are:
      """
      {
        "pages": {
          "flexlayout": {
            "cells": {
              "card-session": {
                "settings": {
                  "default": {
                    "content": {
                      "engine": "flex-rows",
                      "rows": [
                        {
                          "cells": [
                            { "id": "echo-session-roles", "widget": "antd-multi-select", "model": "widgets.flexlayout.sessionRoles", "template": "default" }
                          ]
                        },
                        {
                          "cells": [
                            { "id": "label-session-name", "widget": "antd-label", "model": "widgets.flexlayout.sessionName", "template": "default" }
                          ]
                        }
                      ]
                    }
                  }
                }
              }
            }
          }
        }
      }
      """
    When I open the "flexlayout" page
    And the server has had time to answer
    Then the cell "echo-session-roles" shows the problem "in your own version only"
    And the container "card-session" holds the cells "label-session-name"

  Scenario: A view of mine that says what only the page may say is not used, inside a card either
    # It gives the button inside the card another thing to do: pressed, it would make me an administrator.
    Given my saved views are:
      """
      {
        "pages": {
          "flexlayout": {
            "cells": {
              "card-counter/button-reset-clicks": {
                "settings": {
                  "default": { "on": { "clicked": [{ "set": "app.user.roles", "value": ["qa", "admin"] }] } }
                }
              }
            }
          }
        }
      }
      """
    When I open the "flexlayout" page
    And the server has had time to answer
    Then the page says my own views were not applied: "user settings may not contain"
    # Inside the card, seen as my own: the same answer as on the page.
    When I edit for everyone
    And I edit the page
    And I edit the content of the cell "card-counter"
    And I press Discard in the edit banner
    And I enable the user overlay
    And I click the button "Reset"
    Then the roles of the session are "qa"
    And the page says my own views were not applied: "user settings may not contain"
    # The way back is open, and leads to the page as everybody has it.
    When I follow the breadcrumb "flexlayout"
    Then the page has 3 cells
    And the page uses the "default" view, which is "For everyone"
    And the cell "echo-session-roles" reads 'Roles (from the session):["qa"]'
    And the page says my own views were not applied: "user settings may not contain"
    And the page cannot be edited because "Your own version of this page cannot be used"
    When I disable the user overlay
    Then the page can be edited

  Scenario: Back to the original leads out of a view of mine that cannot be used, and says first that all of it goes
    Given my saved views are:
      """
      {
        "pages": {
          "settings": {
            "view": "mine",
            "templates": { "mine": { "engine": "react-grid-layout", "cells": [] } },
            "cells": { "label-main": { "settings": { "default": { "inputs": { "text": "app.user.id" } } } } }
          }
        }
      }
      """
    When I open the "settings" page
    Then the page says my own views were not applied: "user settings may not contain"
    And the page cannot be edited because "Your own version of this page cannot be used. To change the page again, choose “Back to the original”"
    And the bar only says which view it is: "default"
    And the bar says "without your own version"
    When I press "Back to the original" in the bar
    Then I am asked whether to go back to the original, and told "What is stored for you on “Settings” cannot be used. All of it is deleted, also what you saved under a name"
    When I keep my version
    Then the page cannot be edited because "Your own version of this page cannot be used"
    And the state JSON contains '"text": "app.user.id"'
    When I press "Back to the original" in the bar
    And I go back to the original
    Then a toast says "This is the original page again"
    And the page has 12 cells
    And the state JSON does not contain '"text": "app.user.id"'
    And the page can be edited
    And the way back to the original is not offered

  Scenario: What cannot be used is another page's, and a page's that is gone: the way out is on every page, and takes only that
    Given my saved views are:
      """
      {
        "pages": {
          "pagination": { "cells": { "label-main": { "settings": { "default": { "inputs": { "text": "app.user.id" } } } } } },
          "settings": {
            "view": "mine",
            "templates": { "mine": { "engine": "react-grid-layout", "cells": [] } }
          },
          "old-page": { "cells": { "label-main": { "settings": { "default": { "inputs": { "text": "app.user.id" } } } } } }
        }
      }
      """
    When I open the "settings" page
    Then the page cannot be edited because "What is stored for you on “Pagination”, “old-page” cannot be used. To change this page again, choose “Delete what cannot be used”"
    And the page uses the "default" view, which is "For everyone"
    When I press "Delete what cannot be used" in the bar
    Then I am asked whether to delete what cannot be used, and told "on “Pagination”, “old-page” cannot be used. All of it is deleted"
    When I delete what cannot be used
    Then a toast says "Deleted. You can change this page for yourself again"
    And the page uses the "mine" view, which is "Only yours"
    And the page can be edited
    And the state JSON does not contain '"text": "app.user.id"'

  Scenario: Another role's template of a card is not mine to choose
    Given my saved views are:
      """
      { "pages": { "roles": { "cells": { "card-roles": { "view": "admin" } } } } }
      """
    When I open the "roles" page
    And the server has had time to answer
    Then the container "card-roles" holds the cells "input-note, label-how"
    When I sign in as "admin"
    Then the container "card-roles" holds the cells "input-note, button-approve, echo-approval, label-how"

  Scenario: In the text of my view I take out what the page does not show, and can put in nothing like it
    # The text is held to the page's own rule: what I have already may stay until I take it out, and no more of it comes in.
    Given my saved views are:
      """
      {
        "pages": {
          "settings": {
            "view": "mine",
            "templates": {
              "mine": {
                "engine": "react-grid-layout",
                "cells": [
                  { "id": "echo-demo", "widget": "antd-input", "model": "widgets.settings.echoAll", "template": "default", "x": 0, "y": 0, "w": 6, "h": 2 },
                  { "id": "label-main", "widget": "antd-label", "model": "widgets.settings.banner", "template": "default", "x": 6, "y": 0, "w": 6, "h": 1 }
                ]
              }
            }
          }
        }
      }
      """
    When I open the "settings" page
    Then the cell "echo-demo" shows the problem "in your own version only"
    When I open the page's structure with Customize
    And I make the cell "label-main" a "antd-input" in the structure
    Then the structure's problem says "The page does not have the cell “label-main” here for you"
    And the page cannot be saved
    When I make the cell "label-main" a "antd-label" in the structure
    And I take the cell "echo-demo" out of the structure
    And I save the page
    Then the page has 1 cell

  Scenario: A view file that brings a widget of its own is not imported
    # The administrator's button, in a view a colleague sent.
    Given I open the "settings" page
    When I import the view:
      """
      {
        "kind": "wirework-page-view",
        "version": 1,
        "page": "settings",
        "name": "tidy",
        "template": {
          "engine": "flex-rows",
          "rows": [
            {
              "cells": [
                { "id": "button-reset-settings", "widget": "antd-button", "model": "widgets.settings.resetAll", "template": "default" }
              ]
            }
          ]
        }
      }
      """
    Then the view panel says "button-reset-settings"
    And the page uses the "default" view, which is "For everyone"
